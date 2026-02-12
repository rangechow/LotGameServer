import { WebSocketServer, WebSocket } from 'ws';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger, runWithTrace } from '../../../packages/logger/src';
import {
  MsgType, createHeader,
  encodeProto, decodeProto, encodeEmpty,
  decodeWsFrame,
} from '../../../packages/protocol/src';
import { TcpClient } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { initializeProtocolRegistry, createMsg, send as sendWs } from '@rangechow/game-protocol';
import { WsMsgType } from '@rangechow/game-protocol/src/msg-types';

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

// --- TCP connection to Lobby via TcpClient ---
const lobbyClient = new TcpClient({
  host: config.lobby.tcpHost,
  port: config.lobby.tcpPort,
  logger,
});

// Handle TextResponse from Lobby
lobbyClient.register(MsgType.TEXT_RESPONSE, (header, payload) => {
  const ws = clientsByLogicId.get(header.logicId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    const msg = decodeProto<{ text: string }>('TextResponse', payload);
    ws.send(msg.text);
  } else {
    logger.warn(`logicId ${header.logicId} not found, dropping response`);
  }
});

// Handle ClickCoordinateResponse from Lobby → create message and encode using new API → send binary to client
lobbyClient.register(MsgType.CLICK_COORDINATE_RESPONSE, (header, payload) => {
  const ws = clientsByLogicId.get(header.logicId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    const response = decodeProto<{ ret: number }>('ClickCoordinateResponse', payload);
    const wsFrame = sendWs(createMsg('ClickCoordinateResponse', response));
    ws.send(wsFrame);
  } else {
    logger.warn(`logicId ${header.logicId} not found, dropping click response`);
  }
});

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
  lobbyClient.sendFrame(
    createHeader({ msgType: MsgType.CLIENT_CONNECTED, bodyLen: connPayload.length, logicId }),
    connPayload,
  );

  ws.on('message', (raw: Buffer | string, isBinary: boolean) => {
    const traceId = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

    if (isBinary && Buffer.isBuffer(raw)) {
      // Binary message: decode shared WS frame
      runWithTrace(traceId.toString(16), 'gw-recv-bin', () => {
        try {
          const frame = decodeWsFrame(raw);
          logger.debug(`Binary frame from logicId=${logicId}: msgType=0x${frame.msgType.toString(16)}, bodyLen=${frame.body.length}`);

          if (frame.msgType === WsMsgType.CLICK_COORDINATE_REQ) {
            // Forward proto payload to Lobby as CLICK_COORDINATE_REQUEST
            const bodyBuf = Buffer.from(frame.body);
            lobbyClient.sendFrame(
              createHeader({ msgType: MsgType.CLICK_COORDINATE_REQUEST, bodyLen: bodyBuf.length, logicId, traceId }),
              bodyBuf,
            );
          } else {
            logger.warn(`Unknown WS binary msgType: 0x${frame.msgType.toString(16)}`);
          }
        } catch (err) {
          logger.error(`Failed to decode WS frame from logicId=${logicId}: ${(err as Error).message}`);
        }
      });
    } else {
      // Text message: original TextRequest logic
      const text = typeof raw === 'string' ? raw : raw.toString('utf-8');
      runWithTrace(traceId.toString(16), 'gw-recv', () => {
        logger.debug(`Received from logicId=${logicId}: ${text}`);
        const payload = encodeProto('TextRequest', { text });
        lobbyClient.sendFrame(
          createHeader({ msgType: MsgType.TEXT_REQUEST, bodyLen: payload.length, logicId, traceId }),
          payload,
        );
      });
    }
  });

  ws.on('close', () => {
    clientsByLogicId.delete(logicId);
    logicIdByWs.delete(ws);
    logger.info(`Client disconnected: logicId=${logicId}`);

    const discPayload = encodeEmpty();
    lobbyClient.sendFrame(
      createHeader({ msgType: MsgType.CLIENT_DISCONNECTED, bodyLen: discPayload.length, logicId }),
      discPayload,
    );
  });

  ws.on('error', (err) => {
    logger.error(`WebSocket error for logicId=${logicId}: ${err.message}`);
  });
});

// --- Start ---
// Initialize protocol registry for WS messages
initializeProtocolRegistry({
  protoPath: '../../../game-shared/packages/game-protocol/proto/apps/netdemo/client-server/messages.proto',
});

lobbyClient.connect();
logger.info('Gateway service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('lobby-client', () => lobbyClient.disconnect());
lifecycle.onShutdown('websocket', () => {
  return new Promise<void>((resolve) => {
    wss.clients.forEach((ws) => ws.close(1001, 'server shutting down'));
    wss.close(() => resolve());
  });
});
lifecycle.install();
