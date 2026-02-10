import * as net from 'net';
import { WebSocketServer, WebSocket } from 'ws';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger, runWithTrace } from '../../../packages/logger/src';
import {
  Header, MsgType, createHeader,
  encodeFrame, FrameDecoder,
  encodeProto, decodeProto, encodeEmpty,
  MessageDispatcher,
} from '../../../packages/protocol/src';

// --- Config ---
const configSchema = z.object({
  gateway: z.object({
    wsPort: z.number().int().min(1).max(65535),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
  }),
  lobby: z.object({
    tcpHost: z.string(),
    tcpPort: z.number().int().min(1).max(65535),
  }),
  logsvr: z.object({
    udpPort: z.number().int().min(1).max(65535),
  }),
});

const config = loadConfig(configSchema);
initLogger({ udpPort: config.logsvr.udpPort });
const logger = createLogger('gateway', config.gateway.logLevel);

// --- Client connection management ---
let nextLogicId = 1n;
const clientsByLogicId = new Map<bigint, WebSocket>();
const logicIdByWs = new Map<WebSocket, bigint>();

function allocLogicId(): bigint {
  return nextLogicId++;
}

// --- TCP connection to Lobby ---
let lobbySocket: net.Socket | null = null;
let reconnectDelay = 1000;
const MAX_RECONNECT_DELAY = 30000;

function sendToLobby(frame: Buffer): void {
  if (lobbySocket && !lobbySocket.destroyed) {
    lobbySocket.write(frame);
  } else {
    logger.warn('Cannot send to lobby, TCP not connected');
  }
}

function sendFrameToLobby(header: Header, payload: Buffer): void {
  sendToLobby(encodeFrame(header, payload));
}

// --- Dispatcher for Lobby -> Gateway messages ---
const dispatcher = new MessageDispatcher(logger, sendToLobby);

// Handle TextResponse from Lobby
dispatcher.register(MsgType.TEXT_RESPONSE, (header, payload) => {
  const ws = clientsByLogicId.get(header.logicId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    const msg = decodeProto<{ text: string }>('TextResponse', payload);
    ws.send(msg.text);
  } else {
    logger.warn(`logicId ${header.logicId} not found, dropping response`);
  }
});

// --- TCP connection ---
function connectToLobby(): void {
  const { tcpHost, tcpPort } = config.lobby;
  logger.info(`Connecting to lobby at ${tcpHost}:${tcpPort}...`);

  lobbySocket = net.createConnection({ host: tcpHost, port: tcpPort });

  const decoder = new FrameDecoder(
    (header, payload) => dispatcher.dispatch(header, payload),
    (err) => {
      logger.error(`Frame decode error: ${err.message}`);
      lobbySocket?.destroy();
    },
  );

  lobbySocket.on('connect', () => {
    logger.info('Connected to lobby');
    reconnectDelay = 1000;
  });

  lobbySocket.on('data', (chunk: Buffer) => {
    decoder.feed(chunk);
  });

  lobbySocket.on('close', () => {
    logger.warn(`Lobby TCP connection closed, reconnecting in ${reconnectDelay}ms...`);
    lobbySocket = null;
    setTimeout(() => {
      reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY);
      connectToLobby();
    }, reconnectDelay);
  });

  lobbySocket.on('error', (err) => {
    logger.error(`Lobby TCP error: ${err.message}`);
  });
}

// --- WebSocket server ---
const wss = new WebSocketServer({ port: config.gateway.wsPort });

wss.on('listening', () => {
  logger.info(`WebSocket server listening on port ${config.gateway.wsPort}`);
});

wss.on('connection', (ws: WebSocket) => {
  const logicId = allocLogicId();
  clientsByLogicId.set(logicId, ws);
  logicIdByWs.set(ws, logicId);
  logger.info(`Client connected: logicId=${logicId}`);

  // Notify Lobby: client connected
  const connPayload = encodeEmpty();
  sendFrameToLobby(
    createHeader({ msgType: MsgType.CLIENT_CONNECTED, bodyLen: connPayload.length, logicId }),
    connPayload,
  );

  ws.on('message', (raw: Buffer | string) => {
    const text = typeof raw === 'string' ? raw : raw.toString('utf-8');
    const traceId = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

    runWithTrace(traceId.toString(16), 'gw-recv', () => {
      logger.debug(`Received from logicId=${logicId}: ${text}`);
      const payload = encodeProto('TextRequest', { text });
      sendFrameToLobby(
        createHeader({ msgType: MsgType.TEXT_REQUEST, bodyLen: payload.length, logicId, traceId }),
        payload,
      );
    });
  });

  ws.on('close', () => {
    clientsByLogicId.delete(logicId);
    logicIdByWs.delete(ws);
    logger.info(`Client disconnected: logicId=${logicId}`);

    const discPayload = encodeEmpty();
    sendFrameToLobby(
      createHeader({ msgType: MsgType.CLIENT_DISCONNECTED, bodyLen: discPayload.length, logicId }),
      discPayload,
    );
  });

  ws.on('error', (err) => {
    logger.error(`WebSocket error for logicId=${logicId}: ${err.message}`);
  });
});

// --- Start ---
connectToLobby();
logger.info('Gateway service starting...');
