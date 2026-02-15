import path from 'path';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger, runWithTrace } from '../../../packages/logger/src';
import {
  MsgType, createHeader,
  encodeProto, decodeProto, encodeEmpty,
} from '../../../packages/protocol/src';
import { TcpClient } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { initializeProtocolRegistry, WsMsgCmd, GameProtocolCodec } from '@rangechow/game-protocol';
import { NetworkServerModule, WebSocketServerTransport, EventEmitter } from '@rangechow/network/server';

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
// connectionId (string from NetworkServerModule) ↔ logicId (bigint for lobby TCP)
let nextLogicId = 1n;
const logicIdByConnId = new Map<string, bigint>();
const connIdByLogicId = new Map<bigint, string>();

function allocLogicId(): bigint {
  return nextLogicId++;
}

// --- TCP connection to Lobby via TcpClient ---
const lobbyClient = new TcpClient({
  host: config.lobby.tcpHost,
  port: config.lobby.tcpPort,
  logger,
});

// --- NetworkServerModule setup ---
const transport = new WebSocketServerTransport();
const codec = new GameProtocolCodec();
const eventBus = new EventEmitter();
const networkServer = new NetworkServerModule({ transport, codec, eventBus });

// Handle TextResponse from Lobby
lobbyClient.register(MsgType.TEXT_RESPONSE, (header, payload) => {
  const connId = connIdByLogicId.get(header.logicId);
  if (connId) {
    const msg = decodeProto<{ text: string }>('TextResponse', payload);
    // TextResponse is plain text, send directly via transport
    transport.send(connId, msg.text);
  } else {
    logger.warn(`logicId ${header.logicId} not found, dropping response`);
  }
});

// Handle ClickCoordinateResponse from Lobby → send via NetworkServerModule
lobbyClient.register(MsgType.CLICK_COORDINATE_RESPONSE, (header, payload) => {
  const connId = connIdByLogicId.get(header.logicId);
  if (connId) {
    const response = decodeProto<{ ret: number }>('ClickCoordinateResponse', payload);
    networkServer.sendTo(connId, WsMsgCmd.CLICK_COORDINATE_RESP, response);
  } else {
    logger.warn(`logicId ${header.logicId} not found, dropping click response`);
  }
});

// --- Connection / disconnection events ---
networkServer.on('listening', () => {
  logger.info(`WebSocket server listening on port ${config.gateway.wsPort}`);
});

networkServer.on('connection', (connectionId: string) => {
  const logicId = allocLogicId();
  logicIdByConnId.set(connectionId, logicId);
  connIdByLogicId.set(logicId, connectionId);
  logger.info(`Client connected: connId=${connectionId}, logicId=${logicId}`);

  // Notify Lobby: client connected
  const connPayload = encodeEmpty();
  lobbyClient.sendFrame(
    createHeader({ msgType: MsgType.CLIENT_CONNECTED, bodyLen: connPayload.length, logicId }),
    connPayload,
  );
});

networkServer.on('disconnection', (connectionId: string, code: number, reason: string) => {
  const logicId = logicIdByConnId.get(connectionId);
  if (logicId !== undefined) {
    logicIdByConnId.delete(connectionId);
    connIdByLogicId.delete(logicId);
    logger.info(`Client disconnected: connId=${connectionId}, logicId=${logicId}`);

    const discPayload = encodeEmpty();
    lobbyClient.sendFrame(
      createHeader({ msgType: MsgType.CLIENT_DISCONNECTED, bodyLen: discPayload.length, logicId }),
      discPayload,
    );
  }
});

networkServer.on('error', (error: Error) => {
  logger.error(`WebSocket server error: ${error.message}`);
});

// --- Message handler: ClickCoordinateRequest ---
networkServer.onMessage(WsMsgCmd.CLICK_COORDINATE_REQ, (connectionId, msgId, payload) => {
  const logicId = logicIdByConnId.get(connectionId);
  if (logicId === undefined) {
    logger.warn(`Unknown connectionId=${connectionId}, dropping message`);
    return;
  }

  const traceId = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

  runWithTrace(traceId.toString(16), 'gw-recv-bin', () => {
    logger.debug(`ClickCoordinateReq from connId=${connectionId}, logicId=${logicId}`);

    // Re-encode the decoded payload to protobuf bytes for lobby forwarding
    const bodyBuf = encodeProto('ClickCoordinateRequest', payload);
    lobbyClient.sendFrame(
      createHeader({ msgType: MsgType.CLICK_COORDINATE_REQUEST, bodyLen: bodyBuf.length, logicId, traceId }),
      bodyBuf,
    );
  });
});

// --- Start ---
// Initialize protocol registry for WS messages
initializeProtocolRegistry({
  protoPath: path.resolve(__dirname, '../../../packages/protocol/proto/apps/netdemo/client-server/messages.proto'),
});

lobbyClient.connect();
networkServer.listen(config.gateway.wsPort);
logger.info('Gateway service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('lobby-client', () => lobbyClient.disconnect());
lifecycle.onShutdown('websocket', () => networkServer.close());
lifecycle.install();
