import {
  MsgType, createHeader,
  encodeProto, decodeProto,
} from '../../../../packages/protocol/src';
import type { TcpServer } from '../../../../packages/network/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { Logger } from '../../../../packages/logger/src';
import type { DownlinkRouter } from '../systems/downlink-router';

const REGISTRATION_TIMEOUT_MS = 10_000;

/**
 * Register the SERVICE_REGISTER_REQ handler and associated connection
 * lifecycle hooks on the internal TcpServer.
 *
 * Responsibilities:
 *  - Enforce a registration timeout: backend peers that do not send
 *    SERVICE_REGISTER_REQ within REGISTRATION_TIMEOUT_MS are disconnected.
 *  - On disconnect: cancel pending timer, unregister from ServiceRegistry,
 *    clean up peerNodeIds mapping.
 *  - On SERVICE_REGISTER_REQ: decode request, register with ServiceRegistry,
 *    register downlink handlers, and reply with SERVICE_REGISTER_RESP.
 */
export function registerServiceRegisterHandler(
  internalServer: TcpServer,
  config: { nodeId: number },
  logger: Logger,
  registry: ServiceRegistry,
  downlinkRouter: DownlinkRouter,
  peerNodeIds: Map<string, number>,
): void {
  const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // ── Registration timeout on connect ──────────────────────────────────
  internalServer.onConnect((peerId) => {
    const timer = setTimeout(() => {
      logger.warn(`Peer ${peerId} did not register within ${REGISTRATION_TIMEOUT_MS / 1000}s, disconnecting`);
      pendingTimers.delete(peerId);
      internalServer.disconnectPeer(peerId);
    }, REGISTRATION_TIMEOUT_MS);
    pendingTimers.set(peerId, timer);
  });

  // ── Cleanup on disconnect ────────────────────────────────────────────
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

  // ── SERVICE_REGISTER_REQ handler ─────────────────────────────────────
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
      downlinkRouter.registerCmds(request.cmds);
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
      srcId: config.nodeId,
      destId: header.srcId,
      msgId: header.msgId,
    });
    internalServer.sendFrame(peerId, respHeader, respBody);
  });
}
