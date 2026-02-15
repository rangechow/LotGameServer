import { loadConfig, z } from '../../../packages/config/src';
import { initLogger, createLogger } from '../../../packages/logger/src';
import {
  MsgType, createHeader,
  encodeProto, decodeProto,
} from '../../../packages/protocol/src';
import { TcpClient } from '../../../packages/network/src';
import { Lifecycle } from '../../../packages/lifecycle/src';

// --- Config ---
const configSchema = z.object({
  lobby: z.object({
    nodeId: z.number().int().min(1).max(65535),
    serviceType: z.string(),
    serviceId: z.string(),
    gateways: z.array(z.object({
      host: z.string(),
      port: z.number().int().min(1).max(65535),
    })).min(1),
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
// logicId → gatewayNodeId mapping (tracks which gateway each client is on)
const onlineClients = new Set<bigint>();
const clientGatewayMap = new Map<bigint, number>();

// --- Gateway connection management ---
// All TcpClient instances (one per configured gateway address)
const gatewayClients: TcpClient[] = [];
// gatewayNodeId → TcpClient (established after successful registration)
const gatewayNodeMap = new Map<number, TcpClient>();

// Commands this lobby service handles (used in SERVICE_REGISTER_REQ).
// Both request cmds (routed TO this service) and response cmds (sent BY
// this service back through the gateway) must be declared so the gateway
// can register downlink handlers for responses.
const HANDLED_CMDS = [
  MsgType.TEXT_REQ,
  MsgType.TEXT_RESP,
  MsgType.CLICK_COORDINATE_REQ,
  MsgType.CLICK_COORDINATE_RESP,
  MsgType.MULTIPLY_REQ,
  MsgType.MULTIPLY_RESP,
];

// --- Shared handler registration ---
// Register business handlers on a TcpClient instance.
// Each TcpClient (one per gateway) gets the same set of handlers.
function registerHandlers(client: TcpClient): void {
  // Handle SERVICE_REGISTER_RESP
  client.register(MsgType.SERVICE_REGISTER_RESP, (header, payload) => {
    const resp = decodeProto<{ code: number; message: string }>('ServiceRegisterResponse', payload);
    if (resp.code === 0) {
      const gatewayNodeId = header.srcId;
      gatewayNodeMap.set(gatewayNodeId, client);
      logger.info(`Registered with Gateway nodeId=${gatewayNodeId}`);
    } else {
      logger.error(`Registration failed: code=${resp.code}, message=${resp.message}`);
      client.disconnect(); // Will auto-reconnect and retry
    }
  });

  // Handle CLIENT_CONNECTED
  client.register(MsgType.CLIENT_CONNECTED, (header) => {
    onlineClients.add(header.logicId);
    clientGatewayMap.set(header.logicId, header.srcId);
    logger.info(`Client online: logicId=${header.logicId} (total: ${onlineClients.size})`);
  });

  // Handle CLIENT_DISCONNECTED
  client.register(MsgType.CLIENT_DISCONNECTED, (header) => {
    onlineClients.delete(header.logicId);
    clientGatewayMap.delete(header.logicId);
    logger.info(`Client offline: logicId=${header.logicId} (total: ${onlineClients.size})`);
  });

  // Handle TEXT_REQ
  client.register(MsgType.TEXT_REQ, (header, payload, ctx) => {
    const msg = decodeProto<{ text: string }>('TextRequest', payload);
    logger.info(`Request from logicId=${header.logicId}: ${msg.text}`);

    const responseText = msg.text === 'hello' ? 'world' : msg.text;
    const responsePayload = encodeProto('TextResponse', { text: responseText });
    ctx.reply(MsgType.TEXT_RESP, responsePayload);
  });

  // Handle CLICK_COORDINATE_REQ
  client.register(MsgType.CLICK_COORDINATE_REQ, (header, payload, ctx) => {
    const msg = decodeProto<{ x: number; y: number }>('ClickCoordinateRequest', payload);
    logger.info(`Click from logicId=${header.logicId}: (${msg.x}, ${msg.y})`);

    const responsePayload = encodeProto('ClickCoordinateResponse', { ret: 0 });
    ctx.reply(MsgType.CLICK_COORDINATE_RESP, responsePayload);
  });

  // Handle MULTIPLY_REQ
  client.register(MsgType.MULTIPLY_REQ, (header, payload, ctx) => {
    const msg = decodeProto<{ value: number }>('MultiplyRequest', payload);
    logger.info(`Multiply from logicId=${header.logicId}: value=${msg.value}`);

    const result = msg.value * 100;
    const responsePayload = encodeProto('MultiplyResponse', { result });
    ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
  });
}

// --- Create TcpClients for each configured gateway ---
for (const gw of config.lobby.gateways) {
  const client = new TcpClient({
    host: gw.host,
    port: gw.port,
    logger,
  });

  // 9.2 Auto-register on connect (also handles reconnect)
  client.onConnect(() => {
    logger.info(`Connected to Gateway ${gw.host}:${gw.port}, sending registration`);
    const body = encodeProto('ServiceRegisterRequest', {
      serviceType: config.lobby.serviceType,
      serviceId: config.lobby.serviceId,
      cmds: HANDLED_CMDS,
    });
    const header = createHeader({
      msgType: MsgType.SERVICE_REGISTER_REQ,
      bodyLen: body.length,
      srcId: config.lobby.nodeId,
    });
    client.sendFrame(header, body);
  });

  // 9.5 Clean up gateway mapping on disconnect
  client.onDisconnect(() => {
    logger.warn(`Disconnected from Gateway ${gw.host}:${gw.port}`);
    // Remove this client from gatewayNodeMap (find by value)
    for (const [nodeId, c] of gatewayNodeMap) {
      if (c === client) {
        gatewayNodeMap.delete(nodeId);
        logger.info(`Removed Gateway nodeId=${nodeId} from connection map`);
        break;
      }
    }
  });

  // Register all message handlers on this client
  registerHandlers(client);

  gatewayClients.push(client);
}

// --- Convenience push/broadcast functions ---

/**
 * Push a text message to a specific client via the correct Gateway.
 * Looks up which Gateway the client is connected through and routes accordingly.
 */
export function pushTo(logicId: bigint, text: string): void {
  const gatewayNodeId = clientGatewayMap.get(logicId);
  if (gatewayNodeId === undefined) {
    logger.warn(`Cannot push to logicId=${logicId}, gateway mapping not found`);
    return;
  }
  const targetGateway = gatewayNodeMap.get(gatewayNodeId);
  if (!targetGateway) {
    logger.warn(`Cannot push to logicId=${logicId}, gateway nodeId=${gatewayNodeId} not connected`);
    return;
  }
  const payload = encodeProto('TextResponse', { text });
  targetGateway.sendFrame(
    createHeader({
      msgType: MsgType.TEXT_RESP,
      bodyLen: payload.length,
      logicId,
      srcId: config.lobby.nodeId,
      destId: gatewayNodeId,
    }),
    payload,
  );
}

export function broadcast(text: string): void {
  for (const logicId of onlineClients) {
    pushTo(logicId, text);
  }
}

// --- Start: connect to all Gateways ---
for (const client of gatewayClients) {
  client.connect();
}
logger.info('Lobby service starting...');

// --- Lifecycle ---
const lifecycle = new Lifecycle({ logger });
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.onShutdown('gateway-clients', () => {
  for (const client of gatewayClients) {
    client.disconnect();
  }
  onlineClients.clear();
  clientGatewayMap.clear();
  gatewayNodeMap.clear();
});
lifecycle.install();
