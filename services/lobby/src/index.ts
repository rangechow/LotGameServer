import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import {
  MsgType, createHeader,
  encodeProto, decodeProto,
} from '../../../packages/protocol/src';
import { TcpServer } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';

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

// --- TCP Server ---
const server = new TcpServer({ port: config.lobby.tcpPort, logger });

// Convenience: push to a client via the first connected peer (Gateway)
let currentPeerId: string | null = null;

server.onConnect((peerId) => {
  currentPeerId = peerId;
});

server.onDisconnect((peerId) => {
  if (currentPeerId === peerId) {
    currentPeerId = null;
  }
  onlineClients.clear();
});

export function pushTo(logicId: bigint, text: string): void {
  if (!currentPeerId) {
    logger.warn('Cannot push, no gateway connected');
    return;
  }
  const payload = encodeProto('TextResponse', { text });
  server.sendFrame(
    currentPeerId,
    createHeader({ msgType: MsgType.TEXT_RESPONSE, bodyLen: payload.length, logicId }),
    payload,
  );
}

export function broadcast(text: string): void {
  for (const logicId of onlineClients) {
    pushTo(logicId, text);
  }
}

// --- Register handlers ---

// Handle CLIENT_CONNECTED
server.register(MsgType.CLIENT_CONNECTED, (header) => {
  onlineClients.add(header.logicId);
  logger.info(`Client online: logicId=${header.logicId} (total: ${onlineClients.size})`);
});

// Handle CLIENT_DISCONNECTED
server.register(MsgType.CLIENT_DISCONNECTED, (header) => {
  onlineClients.delete(header.logicId);
  logger.info(`Client offline: logicId=${header.logicId} (total: ${onlineClients.size})`);
});

// Handle TEXT_REQUEST
server.register(MsgType.TEXT_REQUEST, (header, payload, ctx) => {
  const msg = decodeProto<{ text: string }>('TextRequest', payload);
  logger.info(`Request from logicId=${header.logicId}: ${msg.text}`);

  const responseText = msg.text === 'hello' ? 'world' : msg.text;
  const responsePayload = encodeProto('TextResponse', { text: responseText });
  ctx.reply(MsgType.TEXT_RESPONSE, responsePayload);
});

// Handle CLICK_COORDINATE_REQUEST
server.register(MsgType.CLICK_COORDINATE_REQUEST, (header, payload, ctx) => {
  const msg = decodeProto<{ x: number; y: number }>('ClickCoordinateRequest', payload);
  logger.info(`Click from logicId=${header.logicId}: (${msg.x}, ${msg.y})`);

  const responsePayload = encodeProto('ClickCoordinateResponse', { ret: 0 });
  ctx.reply(MsgType.CLICK_COORDINATE_RESPONSE, responsePayload);
});

// --- Start ---
server.start();
logger.info('Lobby service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('tcp-server', () => {
  server.stop();
  onlineClients.clear();
});
lifecycle.install();
