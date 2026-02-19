import { decodeWsFrame, createHeader, MsgType } from '../../../../packages/protocol/src';
import type { TcpServer } from '../../../../packages/network/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { Logger } from '../../../../packages/logger/src';
import type { WebSocketServerTransport } from '@rangechow/network/server';
import type { ClientConnection } from './client-connection';
import { SessionState } from '../models/client-session';

/** Ordered state values for comparison (higher = more permissive) */
const STATE_ORDER: Record<SessionState, number> = {
  [SessionState.New]: 0,
  [SessionState.Authenticated]: 1,
  [SessionState.LoggedIn]: 2,
  [SessionState.Disconnecting]: 3,
  [SessionState.Disconnected]: 4,
};

/**
 * Handles the uplink path: client -> gateway -> backend service.
 *
 * Listens on the raw WebSocket transport 'message' event to intercept ALL
 * client messages. Decodes the WS frame, looks up the target service via the
 * ServiceRegistry's CmdRouteTable, picks an instance via consistent hashing,
 * and forwards the message over the internal TCP bus.
 */
export class UplinkRouter {
  private readonly nodeId: number;
  private readonly logger: Logger;
  private readonly clientConnection: ClientConnection;
  private readonly registry: ServiceRegistry;
  private readonly internalServer: TcpServer;
  private readonly peerNodeIds: Map<string, number>;

  constructor(
    config: { nodeId: number },
    logger: Logger,
    clientConnection: ClientConnection,
    registry: ServiceRegistry,
    internalServer: TcpServer,
    peerNodeIds: Map<string, number>,
  ) {
    this.nodeId = config.nodeId;
    this.logger = logger;
    this.clientConnection = clientConnection;
    this.registry = registry;
    this.internalServer = internalServer;
    this.peerNodeIds = peerNodeIds;
  }

  /**
   * Register the transport message listener that routes all incoming client
   * messages to the appropriate backend service.
   */
  setupRouting(transport: WebSocketServerTransport): void {
    transport.on('message', (connectionId: string, rawData: string | ArrayBuffer) => {
      this.handleUplinkMessage(connectionId, rawData);
    });
  }

  // ── Private ──────────────────────────────────────────────────────────

  private handleUplinkMessage(connectionId: string, rawData: string | ArrayBuffer): void {
    if (typeof rawData === 'string') {
this.logger.warn(__LOGSITE__, `Received string message from client ${connectionId}, ignoring`);
      return;
    }

    const logicId = this.clientConnection.getLogicId(connectionId);
    if (logicId === undefined) {
this.logger.warn(__LOGSITE__, `Unknown connectionId=${connectionId}, dropping uplink message`);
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
this.logger.error(__LOGSITE__, `Failed to decode WS frame from ${connectionId}: ${err instanceof Error ? err.message : err}`);
      return;
    }

    // --- Session state check ---
    const session = this.clientConnection.getSession(logicId);
    if (!session) {
this.logger.warn(__LOGSITE__, `Uplink: no session for logicId=${logicId}, dropping cmd 0x${msgCmd.toString(16)}`);
      return;
    }

    if (msgCmd === MsgType.LOGIN_REQ) {
      // LOGIN_REQ requires state >= Authenticated
      if (STATE_ORDER[session.state] < STATE_ORDER[SessionState.Authenticated]) {
this.logger.warn(__LOGSITE__, `Uplink: LOGIN_REQ rejected, logicId=${logicId} state=${session.state} (need >= Authenticated)`);
        return;
      }
    } else {
      // All other business messages require state >= LoggedIn
      if (STATE_ORDER[session.state] < STATE_ORDER[SessionState.LoggedIn]) {
this.logger.warn(__LOGSITE__, `Uplink: cmd 0x${msgCmd.toString(16)} rejected, logicId=${logicId} state=${session.state} (need >= LoggedIn)`);
        return;
      }
    }

    // Look up which service type handles this cmd
    const serviceType = this.registry.getServiceType(msgCmd);
    if (!serviceType) {
this.logger.warn(__LOGSITE__, `Uplink: cmd 0x${msgCmd.toString(16)} has no registered service type, dropping`);
      return;
    }

    // Get the consistent hash ring for this service type
    const pool = this.registry.getServicePool(serviceType);
    if (!pool || pool.size === 0) {
this.logger.error(__LOGSITE__, `Uplink: serviceType '${serviceType}' has no online instances, dropping cmd 0x${msgCmd.toString(16)}`);
      return;
    }

    // Pick a backend instance using consistent hashing on logicId
    const peerId = pool.getNode(logicId.toString());
    if (!peerId) {
this.logger.error(__LOGSITE__, `Uplink: consistent hash returned no node for serviceType '${serviceType}', dropping`);
      return;
    }

    const traceId = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

    // Create internal TCP header: msgType carries the WsMsgCmd value
    const bodyBuf = Buffer.from(wsBody);
    const destNodeId = this.peerNodeIds.get(peerId) ?? 0;
    const internalHeader = createHeader({
      msgType: msgCmd,
      bodyLen: bodyBuf.length,
      srcId: this.nodeId,
      destId: destNodeId,
      logicId,
      msgId,
      traceId,
    });

    this.internalServer.sendFrame(peerId, internalHeader, bodyBuf);

this.logger.debug(
      __LOGSITE__,
      `Uplink: connId=${connectionId}, logicId=${logicId}, cmd=0x${msgCmd.toString(16)} -> ${serviceType}@${peerId}`,
    );
  }
}
