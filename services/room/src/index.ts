import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import { preloadAll } from '@rangechow/game-config';
import { TcpServer } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { GatewayManager } from '../../../packages/gateway-client/src';
import { extractClientCmds } from '../../../packages/handler-registry/src';
import { PerfMonitor, wrapHandlers } from '../../../packages/perf-monitor/src';
import { RandomValueSystem } from './systems/random-value';
import { initContext } from './systems/service-context';
import { createAllHandlers } from './handlers';

// --- Config ---
const configSchema = z.object({
  room: z.object({
    nodeId: z.number().int().min(1).max(65535),
    serviceType: z.string(),
    serviceId: z.string(),
    internalPort: z.number().int().min(1).max(65535),
    gateways: z.array(z.object({
      host: z.string(),
      port: z.number().int().min(1).max(65535),
    })).min(1),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
  }),
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
  }),
  perfsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
    httpPort: z.number().int().min(1).max(65535),
  }).optional(),
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('room', config.room.logLevel);

// --- 预加载游戏配置表 ---
preloadAll().then(() => {
  logger.info(__LOGSITE__, '游戏配置表预加载完成');
}).catch((err) => {
  logger.error(__LOGSITE__, `游戏配置表预加载失败: ${err.message}`);
});

// --- Random Value System ---
const randomValueSystem = new RandomValueSystem(logger);
randomValueSystem.start();

// --- Initialize service context ---
initContext({ logger, randomValueSystem });

// --- Performance Monitor ---
const perfMonitor = new PerfMonitor();

// --- Handlers & client cmd extraction ---
const rawHandlers = createAllHandlers();
const handlers = wrapHandlers(rawHandlers, perfMonitor);
const clientCmds = extractClientCmds(handlers);

// --- Internal TcpServer (for other services to call, e.g. lobbysvr) ---
const internalServer = new TcpServer({
  port: config.room.internalPort,
  logger,
});

for (const h of handlers) {
  internalServer.register(h.cmd, h.handler);
}
internalServer.start();

// --- Gateway Registration ---
const gatewayManager = new GatewayManager(config.room, logger, clientCmds);
gatewayManager.createClients();
gatewayManager.registerSystemHandlers();
gatewayManager.connectAll();

// --- 启动性能监控 ---
perfMonitor.startReporter(10000, logger);

// --- 启用 UDP 上报到 perfsvr（如果配置了 perfsvr） ---
if (config.perfsvr) {
  perfMonitor.startUdpReporter({
    serviceId: config.room.serviceId,
    serviceType: config.room.serviceType,
    perfSvrHost: '127.0.0.1',
    perfSvrPort: config.perfsvr.udpPort,
    intervalMs: 10000,
  });
logger.info(__LOGSITE__, `UDP perf reporter enabled -> 127.0.0.1:${config.perfsvr.udpPort}`);
}

logger.info(__LOGSITE__, 'Room service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('random-value', () => randomValueSystem.stop());
lifecycle.onShutdown('perf-monitor', () => {
  perfMonitor.stopUdpReporter();
  perfMonitor.stopReporter();
});
lifecycle.onShutdown('internal-server', () => internalServer.stop());
lifecycle.onShutdown('gateway-clients', () => gatewayManager.disconnectAll());
lifecycle.install();
