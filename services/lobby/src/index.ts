import * as net from 'net';
import { encode, FrameDecoder, serialize, deserialize, ServiceMessage } from '../../../packages/tcp-codec/src';
import { loadConfig } from '../../../utils/config';

const config = loadConfig();

// --- Online client management ---
const onlineClients = new Set<string>();

// --- Gateway connection ---
let gatewaySocket: net.Socket | null = null;

function sendToGateway(msg: ServiceMessage): void {
  if (gatewaySocket && !gatewaySocket.destroyed) {
    gatewaySocket.write(encode(serialize(msg)));
  } else {
    console.warn(`[lobby] Cannot send to gateway, no connection`);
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
  // Echo handler: respond with the same data
  console.log(`[lobby] Request from ${msg.connId}: ${msg.data}`);
  sendToGateway({ connId: msg.connId, type: 'response', data: msg.data });
}

function handleSystem(msg: ServiceMessage): void {
  if (msg.data === 'connected') {
    onlineClients.add(msg.connId);
    console.log(`[lobby] Client online: ${msg.connId} (total: ${onlineClients.size})`);
  } else if (msg.data === 'disconnected') {
    onlineClients.delete(msg.connId);
    console.log(`[lobby] Client offline: ${msg.connId} (total: ${onlineClients.size})`);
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
      console.warn(`[lobby] Unknown message type: ${msg.type}`);
  }
}

// --- TCP server ---
const server = net.createServer((socket) => {
  console.log(`[lobby] Gateway connected from ${socket.remoteAddress}:${socket.remotePort}`);
  gatewaySocket = socket;

  const decoder = new FrameDecoder(dispatch, (err) => {
    console.error(`[lobby] Frame decode error: ${err.message}`);
    socket.destroy();
  });

  socket.on('data', (chunk: Buffer) => {
    decoder.feed(chunk);
  });

  socket.on('close', () => {
    console.warn('[lobby] Gateway disconnected');
    if (gatewaySocket === socket) {
      gatewaySocket = null;
    }
    onlineClients.clear();
  });

  socket.on('error', (err) => {
    console.error(`[lobby] Socket error: ${err.message}`);
  });
});

server.listen(config.lobby.tcpPort, () => {
  console.log(`[lobby] TCP server listening on port ${config.lobby.tcpPort}`);
});

console.log('[lobby] Lobby service starting...');
