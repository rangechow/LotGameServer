import { loadConfig, z, DbConfigSchema } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import { preloadAll } from '@rangechow/game-config';
import { createDatabase, type Database } from '../../../packages/database/src';
import { MsgType, SystemMsgType } from '../../../packages/protocol/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { InternalNodeManager } from '../../../packages/internal-node/src';
import { GatewayManager } from '../../../packages/gateway-client/src';
import { extractClientCmds } from '../../../packages/handler-registry/src';
import { PerfMonitor, wrapHandlers } from '../../../packages/perf-monitor/src';
import { ClientManager } from './systems/client-manager';
import { initContext, setClientManager } from './systems/service-context';
import { createAllHandlers } from './handlers';

// --- Config ---
const configSchema = z.object({
  lobby: z.object({
    nodeId: z.number().int().min(1).max(65535),
    serviceType: z.string(),
    serviceId: z.string(),
    gateways: z.array(z.object({
      host: z.string(),
      port: z.number().int().min(1).max(65535),
    })).min(1),
    internalNodes: z.array(z.object({
      nodeType: z.string(),
      host: z.string(),
      port: z.number().int().min(1).max(65535),
    })).default([]),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
  }),
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
  }),
  perfsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
    httpPort: z.number().int().min(1).max(65535),
  }).optional(),
  db: DbConfigSchema.optional(),
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('lobby', config.lobby.logLevel);

// --- 预加载游戏配置表 ---
preloadAll().then(() => {
  logger.info(__LOGSITE__, '游戏配置表预加载完成');
}).catch((err) => {
  logger.error(__LOGSITE__, `游戏配置表预加载失败: ${err.message}`);
});

// --- Internal Node Manager (connections to other backend services) ---
const internalNodeManager = new InternalNodeManager(
  config.lobby.internalNodes,
  logger,
  [SystemMsgType.GET_RANDOM_VALUE_RESP],
);

// --- Database（可选） ---
let database: Database | undefined;
if (config.db) {
  database = createDatabase(config.db);
  logger.info(__LOGSITE__, `数据库连接已初始化: ${config.db.host}:${config.db.port}/${config.db.database}`);
}

// --- Initialize service context (database early, clientManager late) ---
initContext({ logger, internalNodeManager, database });

// --- Performance Monitor ---
const perfMonitor = new PerfMonitor();

// --- Handlers & client cmd extraction ---
const rawHandlers = createAllHandlers();
const handlers = wrapHandlers(rawHandlers, perfMonitor);
const clientCmds = extractClientCmds(handlers);

// --- Systems ---
const gatewayManager = new GatewayManager(config.lobby, logger, clientCmds);
gatewayManager.createClients();

const clientManager = new ClientManager({ nodeId: config.lobby.nodeId }, logger, gatewayManager, database);
// Late-bind clientManager into service context (resolves circular dependency)
setClientManager(clientManager);

// --- Register handlers on each gateway client ---
for (const client of gatewayManager.getClients()) {
  // Client lifecycle events
  // Note: CLIENT_CONNECTED only logs. Player creation and DB persistence
  // are handled by loginHandler. The legacy addClient() path is not used.
  client.register(MsgType.CLIENT_CONNECTED, async (header) => {
logger.info(__LOGSITE__, `Client online: logicId=${header.logicId}`);
  });

  client.register(MsgType.CLIENT_DISCONNECTED, (header) => {
    clientManager.removeClient(header.logicId);
logger.info(__LOGSITE__, `Client offline: logicId=${header.logicId} (total: ${clientManager.onlineCount})`);
  });

  // Business message handlers
  for (const h of handlers) {
    client.register(h.cmd, h.handler);
  }
}

// --- System handlers (SERVICE_REGISTER_RESP) ---
gatewayManager.registerSystemHandlers();

// --- Start: connect to all Gateways and internal nodes ---
internalNodeManager.connectAll();
gatewayManager.connectAll();
perfMonitor.startReporter(10000, logger);

// --- Start heartbeat timeout scan ---
clientManager.startHeartbeatScan();

// --- 启用 UDP 上报到 perfsvr（如果配置了 perfsvr） ---
if (config.perfsvr) {
  perfMonitor.startUdpReporter({
    serviceId: config.lobby.serviceId,
    serviceType: config.lobby.serviceType,
    perfSvrHost: '127.0.0.1',
    perfSvrPort: config.perfsvr.udpPort,
    intervalMs: 10000,
  });
logger.info(__LOGSITE__, `UDP perf reporter enabled -> 127.0.0.1:${config.perfsvr.udpPort}`);
}

logger.info(__LOGSITE__, 'Lobby service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('internal-nodes', () => internalNodeManager.disconnectAll());
lifecycle.onShutdown('perf-monitor', () => {
  perfMonitor.stopUdpReporter();
  perfMonitor.stopReporter();
});
lifecycle.onShutdown('heartbeat-scan', () => {
  clientManager.stopHeartbeatScan();
});
lifecycle.onShutdown('gateway-clients', () => {
  gatewayManager.disconnectAll();
  clientManager.clear();
});
if (database) {
  lifecycle.onShutdown('database', async () => {
    await database!.close();
    logger.info(__LOGSITE__, '数据库连接已关闭');
  });
}
lifecycle.install();
