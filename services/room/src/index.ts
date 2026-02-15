import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import { TcpServer } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { GatewayManager } from '../../../packages/gateway-client/src';
import { RandomValueSystem } from './systems/random-value';
import { registerGetRandomValueHandler } from './handlers/get-random-value.handler';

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
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('room', config.room.logLevel);

// --- Random Value System ---
const randomValueSystem = new RandomValueSystem(logger);
randomValueSystem.start();

// --- Internal TcpServer (for other services to call, e.g. lobbysvr) ---
const internalServer = new TcpServer({
  port: config.room.internalPort,
  logger,
});

registerGetRandomValueHandler(internalServer, randomValueSystem, logger);
internalServer.start();

// --- Gateway Registration (client-facing cmds, currently empty) ---
const HANDLED_CMDS: number[] = [];
const gatewayManager = new GatewayManager(config.room, logger, HANDLED_CMDS);
gatewayManager.createClients();
gatewayManager.registerSystemHandlers();
gatewayManager.connectAll();

logger.info('Room service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('random-value', () => randomValueSystem.stop());
lifecycle.onShutdown('internal-server', () => internalServer.stop());
lifecycle.onShutdown('gateway-clients', () => gatewayManager.disconnectAll());
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.install();
