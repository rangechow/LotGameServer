import * as net from 'net';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import {
  Header, MsgType, createHeader,
  encodeFrame, FrameDecoder,
  encodeProto, decodeProto,
  MessageDispatcher,
} from '../../../packages/protocol/src';

// --- Config ---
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
const onlineClients = new Set<bigint>();

// --- Gateway connection ---
let gatewaySocket: net.Socket | null = null;

function sendToGateway(frame: Buffer): void {
  if (gatewaySocket && !gatewaySocket.destroyed) {
    gatewaySocket.write(frame);
  } else {
    logger.warn('Cannot send to gateway, no connection');
  }
}

function sendFrameToGateway(header: Header, payload: Buffer): void {
  sendToGateway(encodeFrame(header, payload));
}

export function pushTo(logicId: bigint, text: string): void {
  const payload = encodeProto('TextResponse', { text });
  sendFrameToGateway(
    createHeader({ msgType: MsgType.TEXT_RESPONSE, bodyLen: payload.length, logicId }),
    payload,
  );
}

export function broadcast(text: string): void {
  for (const logicId of onlineClients) {
    pushTo(logicId, text);
  }
}

// --- Dispatcher for Gateway -> Lobby messages ---
const dispatcher = new MessageDispatcher(logger, sendToGateway);

// Handle CLIENT_CONNECTED
dispatcher.register(MsgType.CLIENT_CONNECTED, (header) => {
  onlineClients.add(header.logicId);
  logger.info(`Client online: logicId=${header.logicId} (total: ${onlineClients.size})`);
});

// Handle CLIENT_DISCONNECTED
dispatcher.register(MsgType.CLIENT_DISCONNECTED, (header) => {
  onlineClients.delete(header.logicId);
  logger.info(`Client offline: logicId=${header.logicId} (total: ${onlineClients.size})`);
});

// Handle TEXT_REQUEST
dispatcher.register(MsgType.TEXT_REQUEST, (header, payload, ctx) => {
  const msg = decodeProto<{ text: string }>('TextRequest', payload);
  logger.info(`Request from logicId=${header.logicId}: ${msg.text}`);

  const responseText = msg.text === 'hello' ? 'world' : msg.text;
  const responsePayload = encodeProto('TextResponse', { text: responseText });
  ctx.reply(MsgType.TEXT_RESPONSE, responsePayload);
});

// --- TCP server ---
const server = net.createServer((socket) => {
  logger.info(`Gateway connected from ${socket.remoteAddress}:${socket.remotePort}`);
  gatewaySocket = socket;

  const decoder = new FrameDecoder(
    (header, payload) => dispatcher.dispatch(header, payload),
    (err) => {
      logger.error(`Frame decode error: ${err.message}`);
      socket.destroy();
    },
  );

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
