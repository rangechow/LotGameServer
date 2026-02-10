import * as net from 'net';
import * as crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { encode, FrameDecoder, serialize, deserialize, ServiceMessage } from '../../../packages/tcp-codec/src';
import { loadConfig } from '../../../utils/config';

const config = loadConfig();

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
    console.warn(`[gateway] Cannot send to lobby, TCP not connected. connId=${msg.connId}`);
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
      console.warn(`[gateway] connId ${msg.connId} not found, dropping ${msg.type} message`);
    }
  }
}

function connectToLobby(): void {
  const { tcpHost, tcpPort } = config.lobby;
  console.log(`[gateway] Connecting to lobby at ${tcpHost}:${tcpPort}...`);

  lobbySocket = net.createConnection({ host: tcpHost, port: tcpPort });

  decoder = new FrameDecoder(handleLobbyMessage, (err) => {
    console.error(`[gateway] Frame decode error: ${err.message}`);
    lobbySocket?.destroy();
  });

  lobbySocket.on('connect', () => {
    console.log(`[gateway] Connected to lobby`);
    reconnectDelay = 1000;
  });

  lobbySocket.on('data', (chunk: Buffer) => {
    decoder.feed(chunk);
  });

  lobbySocket.on('close', () => {
    console.warn(`[gateway] Lobby TCP connection closed, reconnecting in ${reconnectDelay}ms...`);
    lobbySocket = null;
    setTimeout(() => {
      reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY);
      connectToLobby();
    }, reconnectDelay);
  });

  lobbySocket.on('error', (err) => {
    console.error(`[gateway] Lobby TCP error: ${err.message}`);
  });
}

// --- WebSocket server ---
const wss = new WebSocketServer({ port: config.gateway.wsPort });

wss.on('listening', () => {
  console.log(`[gateway] WebSocket server listening on port ${config.gateway.wsPort}`);
});

wss.on('connection', (ws: WebSocket) => {
  const connId = crypto.randomUUID();
  clients.set(connId, ws);
  console.log(`[gateway] Client connected: ${connId}`);

  sendToLobby({ connId, type: 'system', data: 'connected' });

  ws.on('message', (raw: Buffer | string) => {
    const data = typeof raw === 'string' ? raw : raw.toString('utf-8');
    sendToLobby({ connId, type: 'request', data });
  });

  ws.on('close', () => {
    clients.delete(connId);
    console.log(`[gateway] Client disconnected: ${connId}`);
    sendToLobby({ connId, type: 'system', data: 'disconnected' });
  });

  ws.on('error', (err) => {
    console.error(`[gateway] WebSocket error for ${connId}: ${err.message}`);
  });
});

// --- Start ---
connectToLobby();
console.log('[gateway] Gateway service starting...');
