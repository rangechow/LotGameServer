import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import { TcpServer } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { GatewayManager } from '../../../packages/gateway-client/src';
import { extractClientCmds } from '../../../packages/handler-registry/src';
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
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('room', config.room.logLevel);

// --- Random Value System ---
const randomValueSystem = new RandomValueSystem(logger);
randomValueSystem.start();

// --- Initialize service context ---
initContext({ logger, randomValueSystem });

// --- Handlers & client cmd extraction ---
const handlers = createAllHandlers();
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

logger.info('Room service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('random-value', () => randomValueSystem.stop());
lifecycle.onShutdown('internal-server', () => internalServer.stop());
lifecycle.onShutdown('gateway-clients', () => gatewayManager.disconnectAll());
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.install();
