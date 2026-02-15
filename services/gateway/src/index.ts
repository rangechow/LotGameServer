import path from 'path';
import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import {
  MsgType, Header, createHeader,
  encodeProto, decodeProto, encodeEmpty,
  decodeWsFrame, MsgKind,
} from '../../../packages/protocol/src';
import { TcpServer } from '../../../packages/network/src';
import { ServiceRegistry } from '../../../packages/service-registry/src';
import { Lifecycle } from '../../../packages/lifecycle/src';
import { initializeProtocolRegistry, GameProtocolCodec } from '@rangechow/game-protocol';
import { NetworkServerModule, WebSocketServerTransport, EventEmitter } from '@rangechow/network/server';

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
// Client connection management
// ─────────────────────────────────────────────────────────────────────────────

// connectionId (string from NetworkServerModule) <-> logicId (bigint for internal TCP)
let nextLogicId = 1n;
const logicIdByConnId = new Map<string, bigint>();
const connIdByLogicId = new Map<bigint, string>();

function allocLogicId(): bigint {
  return nextLogicId++;
}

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

// ─── Registration timeout ────────────────────────────────────────────────────
// Backend services must send SERVICE_REGISTER_REQ within this window after
// TCP-connecting. Otherwise the connection is forcibly closed.

const REGISTRATION_TIMEOUT_MS = 10_000;
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

// peerId -> nodeId (captured from SERVICE_REGISTER_REQ header.srcId)
const peerNodeIds = new Map<string, number>();

internalServer.onConnect((peerId) => {
  const timer = setTimeout(() => {
    logger.warn(`Peer ${peerId} did not register within ${REGISTRATION_TIMEOUT_MS / 1000}s, disconnecting`);
    pendingTimers.delete(peerId);
    internalServer.disconnectPeer(peerId);
  }, REGISTRATION_TIMEOUT_MS);
  pendingTimers.set(peerId, timer);
});

internalServer.onDisconnect((peerId) => {
  // Cancel pending registration timer if still active
  const timer = pendingTimers.get(peerId);
  if (timer) {
    clearTimeout(timer);
    pendingTimers.delete(peerId);
  }

  // Unregister from ServiceRegistry
  if (registry.isRegistered(peerId)) {
    logger.info(`Backend service peer ${peerId} disconnected, unregistering`);
    registry.unregister(peerId);
  }

  // Clean up nodeId mapping
  peerNodeIds.delete(peerId);
});

// ─── Downlink helper ─────────────────────────────────────────────────────────
// When a backend service sends a response, msgType carries the WsMsgCmd value.
// We dynamically register TcpServer handlers for each cmd declared during
// service registration so those frames get routed to the downlink handler.

const downlinkCmds = new Set<number>();

function registerDownlinkHandler(cmd: number): void {
  if (downlinkCmds.has(cmd)) return;
  downlinkCmds.add(cmd);

  internalServer.register(cmd, (header, payload, _ctx) => {
    handleDownlinkMessage(header, payload);
  });
}

function handleDownlinkMessage(header: Header, payload: Buffer): void {
  // Validate destId matches our nodeId
  if (header.destId !== GATEWAY_NODE_ID) {
    logger.warn(
      `Downlink destId mismatch: got ${header.destId}, expected ${GATEWAY_NODE_ID}. Dropping.`,
    );
    return;
  }

  // Find client connection by logicId
  const connId = connIdByLogicId.get(header.logicId);
  if (!connId) {
    logger.warn(`Downlink: logicId ${header.logicId} not found, dropping response`);
    return;
  }

  // Use msgType as WsMsgCmd, payload is the raw protobuf body
  const msgCmd = header.msgType;
  const msgId = header.msgId;
  const flag = msgId > 0 ? MsgKind.Response : MsgKind.Push;

  // Encode as WS frame and send to client
  const wsFrame = codec.serializeBytes(msgCmd, payload, msgId, flag);
  transport.send(connId, wsFrame);
}

// ─── SERVICE_REGISTER_REQ handler ────────────────────────────────────────────

internalServer.register(MsgType.SERVICE_REGISTER_REQ, (header, payload, ctx) => {
  const peerId = ctx.peerId;
  if (!peerId) {
    logger.error('SERVICE_REGISTER_REQ handler: peerId is missing from context');
    return;
  }

  const request = decodeProto<{ serviceType: string; serviceId: string; cmds: number[] }>(
    'ServiceRegisterRequest',
    payload,
  );

  logger.info(
    `Registration request from peer ${peerId}: serviceType=${request.serviceType}, ` +
    `serviceId=${request.serviceId}, cmds=[${request.cmds.map((c) => '0x' + c.toString(16)).join(', ')}]`,
  );

  const result = registry.register(peerId, request);

  if (result.code === 0) {
    // Cancel the registration timeout timer
    const timer = pendingTimers.get(peerId);
    if (timer) {
      clearTimeout(timer);
      pendingTimers.delete(peerId);
    }

    logger.info(`Service registered: serviceId=${request.serviceId}, serviceType=${request.serviceType}`);

    // Track the backend service's nodeId (from header.srcId) for uplink routing
    peerNodeIds.set(peerId, header.srcId);

    // Register downlink handlers for all declared cmds so backend
    // responses with these msgType values get routed to clients.
    for (const cmd of request.cmds) {
      registerDownlinkHandler(cmd);
    }
  } else {
    logger.warn(`Registration failed for peer ${peerId}: code=${result.code}, message=${result.message}`);
  }

  // Reply with SERVICE_REGISTER_RESP
  const respBody = encodeProto('ServiceRegisterResponse', {
    code: result.code,
    message: result.message,
  });
  const respHeader = createHeader({
    msgType: MsgType.SERVICE_REGISTER_RESP,
    bodyLen: respBody.length,
    srcId: GATEWAY_NODE_ID,
    destId: header.srcId,
    msgId: header.msgId,
  });
  internalServer.sendFrame(peerId, respHeader, respBody);
});

// ─────────────────────────────────────────────────────────────────────────────
// WebSocket server (client-facing)
// ─────────────────────────────────────────────────────────────────────────────

const transport = new WebSocketServerTransport();
const codec = new GameProtocolCodec();
const eventBus = new EventEmitter();
const networkServer = new NetworkServerModule({ transport, codec, eventBus });

// ─── Uplink routing: client -> backend ───────────────────────────────────────
// Listen on the raw transport 'message' event to intercept ALL client messages
// and route them generically via the CmdRouteTable / ServicePool.

transport.on('message', (connectionId: string, rawData: string | ArrayBuffer) => {
  if (typeof rawData === 'string') {
    logger.warn(`Received string message from client ${connectionId}, ignoring`);
    return;
  }

  const logicId = logicIdByConnId.get(connectionId);
  if (logicId === undefined) {
    logger.warn(`Unknown connectionId=${connectionId}, dropping uplink message`);
    return;
  }

  // Decode WS frame to extract msgCmd and protobuf body
  let msgCmd: number;
  let msgId: number;
  let wsBody: Uint8Array;
  try {
    const wsFrame = decodeWsFrame(new Uint8Array(rawData));
    msgCmd = wsFrame.msgCmd;
    msgId = wsFrame.msgId;
    wsBody = wsFrame.body;
  } catch (err) {
    logger.error(`Failed to decode WS frame from ${connectionId}: ${err instanceof Error ? err.message : err}`);
    return;
  }

  // Look up which service type handles this cmd
  const serviceType = registry.getServiceType(msgCmd);
  if (!serviceType) {
    logger.warn(`Uplink: cmd 0x${msgCmd.toString(16)} has no registered service type, dropping`);
    return;
  }

  // Get the consistent hash ring for this service type
  const pool = registry.getServicePool(serviceType);
  if (!pool || pool.size === 0) {
    logger.error(`Uplink: serviceType '${serviceType}' has no online instances, dropping cmd 0x${msgCmd.toString(16)}`);
    return;
  }

  // Pick a backend instance using consistent hashing on logicId
  const peerId = pool.getNode(logicId.toString());
  if (!peerId) {
    logger.error(`Uplink: consistent hash returned no node for serviceType '${serviceType}', dropping`);
    return;
  }

  const traceId = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

  // Create internal TCP header: msgType carries the WsMsgCmd value
  const bodyBuf = Buffer.from(wsBody);
  const destNodeId = peerNodeIds.get(peerId) ?? 0;
  const internalHeader = createHeader({
    msgType: msgCmd,
    bodyLen: bodyBuf.length,
    srcId: GATEWAY_NODE_ID,
    destId: destNodeId,
    logicId,
    msgId,
    traceId,
  });

  internalServer.sendFrame(peerId, internalHeader, bodyBuf);

  logger.debug(
    `Uplink: connId=${connectionId}, logicId=${logicId}, cmd=0x${msgCmd.toString(16)} -> ${serviceType}@${peerId}`,
  );
});

// ─── Client connection / disconnection events ────────────────────────────────

networkServer.on('listening', () => {
  logger.info(`WebSocket server listening on port ${config.gateway.wsPort}`);
});

networkServer.on('connection', (connectionId: string) => {
  const logicId = allocLogicId();
  logicIdByConnId.set(connectionId, logicId);
  connIdByLogicId.set(logicId, connectionId);
  logger.info(`Client connected: connId=${connectionId}, logicId=${logicId}`);

  // Broadcast CLIENT_CONNECTED to all registered backend instances
  broadcastClientEvent(MsgType.CLIENT_CONNECTED, logicId);
});

networkServer.on('disconnection', (connectionId: string, code: number, reason: string) => {
  const logicId = logicIdByConnId.get(connectionId);
  if (logicId !== undefined) {
    logicIdByConnId.delete(connectionId);
    connIdByLogicId.delete(logicId);
    logger.info(`Client disconnected: connId=${connectionId}, logicId=${logicId}`);

    // Broadcast CLIENT_DISCONNECTED to all registered backend instances
    broadcastClientEvent(MsgType.CLIENT_DISCONNECTED, logicId);
  }
});

networkServer.on('error', (error: Error) => {
  logger.error(`WebSocket server error: ${error.message}`);
});

/**
 * Broadcast a client lifecycle event (CONNECTED / DISCONNECTED) to every
 * registered backend service instance.
 */
function broadcastClientEvent(msgType: number, logicId: bigint): void {
  const allPeers = registry.getAllPeerIds();
  if (allPeers.length === 0) return;

  const body = encodeEmpty();
  const header = createHeader({
    msgType,
    bodyLen: body.length,
    srcId: GATEWAY_NODE_ID,
    logicId,
  });

  for (const peerId of allPeers) {
    internalServer.sendFrame(peerId, header, body);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Start
// ─────────────────────────────────────────────────────────────────────────────

// Initialize protocol registry for WS message codec (client-server proto)
initializeProtocolRegistry({
  protoPath: path.resolve(__dirname, '../../../packages/protocol/proto/apps/netdemo/client-server/messages.proto'),
});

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
