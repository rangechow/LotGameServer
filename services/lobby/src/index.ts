import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import { MsgType } from '../../../packages/protocol/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { GatewayManager } from './systems/gateway-manager';
import { ClientManager } from './systems/client-manager';
import { registerAllHandlers } from './handlers';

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
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
  }),
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
  }),
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('lobby', config.lobby.logLevel);

// --- Systems ---
const gatewayManager = new GatewayManager(config.lobby, logger);
gatewayManager.createClients();

const clientManager = new ClientManager({ nodeId: config.lobby.nodeId }, logger, gatewayManager);

// --- Register handlers on each gateway client ---
for (const client of gatewayManager.getClients()) {
  // Client lifecycle events
  client.register(MsgType.CLIENT_CONNECTED, (header) => {
    clientManager.addClient(header.logicId, header.srcId);
    logger.info(`Client online: logicId=${header.logicId} (total: ${clientManager.onlineCount})`);
  });

  client.register(MsgType.CLIENT_DISCONNECTED, (header) => {
    clientManager.removeClient(header.logicId);
    logger.info(`Client offline: logicId=${header.logicId} (total: ${clientManager.onlineCount})`);
  });

  // Business message handlers
  registerAllHandlers(client, { logger });
}

// --- System handlers (SERVICE_REGISTER_RESP) ---
gatewayManager.registerSystemHandlers();

// --- Start: connect to all Gateways ---
gatewayManager.connectAll();
logger.info('Lobby service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('gateway-clients', () => {
  gatewayManager.disconnectAll();
  clientManager.clear();
});
lifecycle.install();
