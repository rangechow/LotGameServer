import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import type { TcpServer } from '../../../../packages/network/src';
import {
  MsgType,
  createHeader,
  create, toBinary, fromBinary,
  ServiceRegisterRequestSchema, ServiceRegisterResponseSchema,
} from '../../../../packages/protocol/src';
import { logger, registry, downlinkRouter, peerNodeIds, config } from '../systems/service-context';

const REGISTRATION_TIMEOUT_MS = 10_000;
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Pure handler for SERVICE_REGISTER_REQ messages.
 */
export function serviceRegisterHandler(header: Header, payload: Buffer, ctx: HandlerContext): void {
  const peerId = ctx.peerId;
  if (!peerId) {
logger.error(__LOGSITE__, 'SERVICE_REGISTER_REQ handler: peerId is missing from context');
    return;
  }

  const request = fromBinary(ServiceRegisterRequestSchema, payload);

logger.info(
    __LOGSITE__,
    `Registration request from peer ${peerId}: serviceType=${request.serviceType}, ` +
    `serviceId=${request.serviceId}, cmds=[${request.cmds.map((c: number) => '0x' + c.toString(16)).join(', ')}]`,
  );

  const result = registry.register(peerId, request);

  if (result.code === 0) {
    // Cancel the registration timeout timer
    const timer = pendingTimers.get(peerId);
    if (timer) {
      clearTimeout(timer);
      pendingTimers.delete(peerId);
    }

logger.info(__LOGSITE__, `Service registered: serviceId=${request.serviceId}, serviceType=${request.serviceType}`);

    // Track the backend service's nodeId (from header.srcId) for uplink routing
    peerNodeIds.set(peerId, header.srcId);

    // Register downlink handlers for all declared cmds so backend
    // responses with these msgType values get routed to clients.
    downlinkRouter.registerCmds(request.cmds);
  } else {
logger.warn(__LOGSITE__, `Registration failed for peer ${peerId}: code=${result.code}, message=${result.message}`);
  }

  // Reply with SERVICE_REGISTER_RESP — must set srcId to gateway's own nodeId
  // so the lobby can map gatewayNodeId correctly in its GatewayManager.
  // Cannot use ctx.reply() because it swaps srcId/destId from the request header,
  // but the request's destId is 0 (lobby doesn't know gateway nodeId yet).
  const respMessage = create(ServiceRegisterResponseSchema, {
    code: result.code,
    message: result.message,
  });
  const respBody = Buffer.from(toBinary(ServiceRegisterResponseSchema, respMessage));
  ctx.sendDirect(createHeader({
    msgType: MsgType.SERVICE_REGISTER_RESP,
    msgId: header.msgId,
    bodyLen: respBody.length,
    srcId: config.nodeId,
    destId: header.srcId,
    logicId: header.logicId,
    traceId: header.traceId,
    spanId: header.spanId,
  }), respBody);
}

/**
 * Sets up connection lifecycle hooks (registration timeout, disconnect cleanup)
 * on the internal TcpServer. Must be called during service startup.
 */
export function setupConnectionLifecycle(internalServer: TcpServer): void {
  // Registration timeout on connect
  internalServer.onConnect((peerId) => {
    const timer = setTimeout(() => {
logger.warn(__LOGSITE__, `Peer ${peerId} did not register within ${REGISTRATION_TIMEOUT_MS / 1000}s, disconnecting`);
      pendingTimers.delete(peerId);
      internalServer.disconnectPeer(peerId);
    }, REGISTRATION_TIMEOUT_MS);
    pendingTimers.set(peerId, timer);
  });

  // Cleanup on disconnect
  internalServer.onDisconnect((peerId) => {
    const timer = pendingTimers.get(peerId);
    if (timer) {
      clearTimeout(timer);
      pendingTimers.delete(peerId);
    }

    if (registry.isRegistered(peerId)) {
logger.info(__LOGSITE__, `Backend service peer ${peerId} disconnected, unregistering`);
      registry.unregister(peerId);
    }

    peerNodeIds.delete(peerId);
  });
}
