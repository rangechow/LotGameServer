import path from 'path';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import { TcpServer } from '../../../packages/network/src';
import { ServiceRegistry } from '../../../packages/service-registry/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { initializeProtocolRegistry, GameProtocolCodec } from '@rangechow/game-protocol';
import { NetworkServerModule, WebSocketServerTransport, EventEmitter } from '@rangechow/network/server';

import { ClientConnection } from './systems/client-connection';
import { UplinkRouter } from './systems/uplink-router';
import { DownlinkRouter } from './systems/downlink-router';
import { initContext } from './systems/service-context';
import { createAllHandlers } from './handlers';
import { setupConnectionLifecycle } from './handlers/service-register.handler';

// ─────────────────────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────────────────────

const configSchema = z.object({
  gateway: z.object({
    nodeId: z.number().int().min(1).max(65535),
    wsPort: z.number().int().min(1).max(65535),
    internalPort: z.number().int().min(1).max(65535),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
  }),
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
  }),
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('gateway', config.gateway.logLevel);

const GATEWAY_NODE_ID = config.gateway.nodeId;

// ─────────────────────────────────────────────────────────────────────────────
// ServiceRegistry
// ─────────────────────────────────────────────────────────────────────────────

const registry = new ServiceRegistry();

// ─────────────────────────────────────────────────────────────────────────────
// Internal TcpServer (accepts connections from backend services)
// ─────────────────────────────────────────────────────────────────────────────

const internalServer = new TcpServer({
  port: config.gateway.internalPort,
  logger,
});

// peerId -> nodeId (shared between service-register handler and uplink router)
const peerNodeIds = new Map<string, number>();

// ─────────────────────────────────────────────────────────────────────────────
// WebSocket server (client-facing)
// ─────────────────────────────────────────────────────────────────────────────

const transport = new WebSocketServerTransport();
const codec = new GameProtocolCodec();
const eventBus = new EventEmitter();
const networkServer = new NetworkServerModule({ transport, codec, eventBus });

// ─────────────────────────────────────────────────────────────────────────────
// Initialize protocol registry for WS message codec (client-server proto)
// ─────────────────────────────────────────────────────────────────────────────

initializeProtocolRegistry({
  protoPath: path.resolve(__dirname, '../../../packages/protocol/proto/apps/netdemo/client-server/messages.proto'),
});

// ─────────────────────────────────────────────────────────────────────────────
// Systems
// ─────────────────────────────────────────────────────────────────────────────

const clientConnection = new ClientConnection(
  { nodeId: GATEWAY_NODE_ID },
  logger,
  internalServer,
  registry,
);

const uplinkRouter = new UplinkRouter(
  { nodeId: GATEWAY_NODE_ID },
  logger,
  clientConnection,
  registry,
  internalServer,
  peerNodeIds,
);

const downlinkRouter = new DownlinkRouter(
  { nodeId: GATEWAY_NODE_ID },
  logger,
  clientConnection,
  internalServer,
  transport,
  codec,
);

// ─────────────────────────────────────────────────────────────────────────────
// Initialize service context
// ─────────────────────────────────────────────────────────────────────────────

initContext({
  logger,
  registry,
  downlinkRouter,
  peerNodeIds,
  config: { nodeId: GATEWAY_NODE_ID },
});

// ─────────────────────────────────────────────────────────────────────────────
// Uplink routing: client -> backend
// ─────────────────────────────────────────────────────────────────────────────

uplinkRouter.setupRouting(transport);

// ─────────────────────────────────────────────────────────────────────────────
// Client connection / disconnection events
// ─────────────────────────────────────────────────────────────────────────────

networkServer.on('listening', () => {
  logger.info(`WebSocket server listening on port ${config.gateway.wsPort}`);
});

networkServer.on('connection', (connectionId: string) => {
  clientConnection.handleConnection(connectionId);
});

networkServer.on('disconnection', (connectionId: string, _code: number, _reason: string) => {
  clientConnection.handleDisconnection(connectionId);
});

networkServer.on('error', (error: Error) => {
  logger.error(`WebSocket server error: ${error.message}`);
});

// ─────────────────────────────────────────────────────────────────────────────
// Service registration handler & connection lifecycle
// ─────────────────────────────────────────────────────────────────────────────

setupConnectionLifecycle(internalServer);

const handlers = createAllHandlers();
for (const h of handlers) {
  internalServer.register(h.cmd, h.handler);
}

// ─────────────────────────────────────────────────────────────────────────────
// Start
// ─────────────────────────────────────────────────────────────────────────────

internalServer.start();
networkServer.listen(config.gateway.wsPort);
logger.info('Gateway service starting...');

// ─────────────────────────────────────────────────────────────────────────────
// Lifecycle
// ─────────────────────────────────────────────────────────────────────────────

const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('internal-server', () => internalServer.stop());
lifecycle.onShutdown('websocket', () => networkServer.close());
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.install();
