import * as net from 'net';
import { encode, FrameDecoder, serialize, deserialize, ServiceMessage } from '../../../packages/tcp-codec/src';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';

const configSchema = z.object({
  lobby: z.object({
    tcpHost: z.string().optional(),
    tcpPort: z.number().int().min(1).max(65535),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
  }),
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
  }),
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('lobby', config.lobby.logLevel);

// --- Online client management ---
const onlineClients = new Set<string>();

// --- Gateway connection ---
let gatewaySocket: net.Socket | null = null;

function sendToGateway(msg: ServiceMessage): void {
  if (gatewaySocket && !gatewaySocket.destroyed) {
    gatewaySocket.write(encode(serialize(msg)));
  } else {
    logger.warn(`Cannot send to gateway, no connection`);
  }
}

export function pushTo(connId: string, data: string): void {
  sendToGateway({ connId, type: 'push', data });
}

export function broadcast(data: string): void {
  for (const connId of onlineClients) {
    pushTo(connId, data);
  }
}

// --- Message dispatcher ---
function handleRequest(msg: ServiceMessage): void {
  logger.info(`Request from ${msg.connId}: ${msg.data}`);
  const responseData = msg.data === 'hello' ? 'world' : msg.data;
  sendToGateway({ connId: msg.connId, type: 'response', data: responseData });
}

function handleSystem(msg: ServiceMessage): void {
  if (msg.data === 'connected') {
    onlineClients.add(msg.connId);
    logger.info(`Client online: ${msg.connId} (total: ${onlineClients.size})`);
  } else if (msg.data === 'disconnected') {
    onlineClients.delete(msg.connId);
    logger.info(`Client offline: ${msg.connId} (total: ${onlineClients.size})`);
  }
}

function dispatch(payload: string): void {
  const msg = deserialize(payload);
  if (!msg) return;

  switch (msg.type) {
    case 'request':
      handleRequest(msg);
      break;
    case 'system':
      handleSystem(msg);
      break;
    default:
      logger.warn(`Unknown message type: ${msg.type}`);
  }
}

// --- TCP server ---
const server = net.createServer((socket) => {
  logger.info(`Gateway connected from ${socket.remoteAddress}:${socket.remotePort}`);
  gatewaySocket = socket;

  const decoder = new FrameDecoder(dispatch, (err) => {
    logger.error(`Frame decode error: ${err.message}`);
    socket.destroy();
  });

  socket.on('data', (chunk: Buffer) => {
    decoder.feed(chunk);
  });

  socket.on('close', () => {
    logger.warn('Gateway disconnected');
    if (gatewaySocket === socket) {
      gatewaySocket = null;
    }
    onlineClients.clear();
  });

  socket.on('error', (err) => {
    logger.error(`Socket error: ${err.message}`);
  });
});

server.listen(config.lobby.tcpPort, () => {
  logger.info(`TCP server listening on port ${config.lobby.tcpPort}`);
});

logger.info('Lobby service starting...');
