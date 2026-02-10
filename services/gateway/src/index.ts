import * as net from 'net';
import * as crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { encode, FrameDecoder, serialize, deserialize, ServiceMessage } from '../../../packages/tcp-codec/src';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger, runWithTrace } from '../../../packages/logger/src';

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
const clients = new Map<string, WebSocket>();

// --- TCP connection to Lobby ---
let lobbySocket: net.Socket | null = null;
let reconnectDelay = 1000;
const MAX_RECONNECT_DELAY = 30000;
let decoder: FrameDecoder;

function sendToLobby(msg: ServiceMessage): void {
  if (lobbySocket && !lobbySocket.destroyed) {
    lobbySocket.write(encode(serialize(msg)));
  } else {
    logger.warn(`Cannot send to lobby, TCP not connected. connId=${msg.connId}`);
  }
}

function handleLobbyMessage(payload: string): void {
  const msg = deserialize(payload);
  if (!msg) return;

  if (msg.type === 'response' || msg.type === 'push') {
    const ws = clients.get(msg.connId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(msg.data);
    } else {
      logger.warn(`connId ${msg.connId} not found, dropping ${msg.type} message`);
    }
  }
}

function connectToLobby(): void {
  const { tcpHost, tcpPort } = config.lobby;
  logger.info(`Connecting to lobby at ${tcpHost}:${tcpPort}...`);

  lobbySocket = net.createConnection({ host: tcpHost, port: tcpPort });

  decoder = new FrameDecoder(handleLobbyMessage, (err) => {
    logger.error(`Frame decode error: ${err.message}`);
    lobbySocket?.destroy();
  });

  lobbySocket.on('connect', () => {
    logger.info(`Connected to lobby`);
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
  const connId = crypto.randomUUID();
  clients.set(connId, ws);
  logger.info(`Client connected: ${connId}`);

  sendToLobby({ connId, type: 'system', data: 'connected' });

  ws.on('message', (raw: Buffer | string) => {
    const data = typeof raw === 'string' ? raw : raw.toString('utf-8');
    const traceId = crypto.randomUUID().substring(0, 8);
    runWithTrace(traceId, 'gw-recv', () => {
      logger.debug(`Received from ${connId}: ${data}`);
      sendToLobby({ connId, type: 'request', data });
    });
  });

  ws.on('close', () => {
    clients.delete(connId);
    logger.info(`Client disconnected: ${connId}`);
    sendToLobby({ connId, type: 'system', data: 'disconnected' });
  });

  ws.on('error', (err) => {
    logger.error(`WebSocket error for ${connId}: ${err.message}`);
  });
});

// --- Start ---
connectToLobby();
logger.info('Gateway service starting...');
