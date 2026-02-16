import type { Header } from '../../../../packages/protocol/src';
import { MsgKind } from '../../../../packages/protocol/src';
import type { TcpServer } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import type { WebSocketServerTransport } from '@rangechow/network/server';
import type { GameProtocolCodec } from '@rangechow/game-protocol';
import type { ClientConnection } from './client-connection';

/**
 * Handles the downlink path: backend service -> gateway -> client.
 *
 * When a backend service sends a response or push, the msgType in the internal
 * TCP header carries the WsMsgCmd value. The DownlinkRouter dynamically
 * registers TcpServer handlers for each cmd declared during service
 * registration so those frames get routed back to the correct WebSocket client.
 */
export class DownlinkRouter {
  private readonly downlinkCmds = new Set<number>();

  private readonly nodeId: number;
  private readonly logger: Logger;
  private readonly clientConnection: ClientConnection;
  private readonly internalServer: TcpServer;
  private readonly transport: WebSocketServerTransport;
  private readonly codec: GameProtocolCodec;

  constructor(
    config: { nodeId: number },
    logger: Logger,
    clientConnection: ClientConnection,
    internalServer: TcpServer,
    transport: WebSocketServerTransport,
    codec: GameProtocolCodec,
  ) {
    this.nodeId = config.nodeId;
    this.logger = logger;
    this.clientConnection = clientConnection;
    this.internalServer = internalServer;
    this.transport = transport;
    this.codec = codec;
  }

  /**
   * Register a downlink handler for the given cmd on the internal TcpServer.
   * Idempotent — skips if the cmd is already registered.
   */
  registerCmd(cmd: number): void {
    if (this.downlinkCmds.has(cmd)) return;
    this.downlinkCmds.add(cmd);

    this.internalServer.register(cmd, (header, payload, _ctx) => {
      this.handleDownlinkMessage(header, payload);
    });
  }

  /**
   * Convenience method to register multiple downlink handlers at once.
   */
  registerCmds(cmds: number[]): void {
    for (const cmd of cmds) {
      this.registerCmd(cmd);
    }
  }

  // ── Private ──────────────────────────────────────────────────────────

  private handleDownlinkMessage(header: Header, payload: Buffer): void {
    // Validate destId matches our nodeId
    if (header.destId !== this.nodeId) {
this.logger.warn(
        __LOGSITE__,
        `Downlink destId mismatch: got ${header.destId}, expected ${this.nodeId}. Dropping.`,
      );
      return;
    }

    // Find client connection by logicId
    const connId = this.clientConnection.getConnectionId(header.logicId);
    if (!connId) {
this.logger.warn(__LOGSITE__, `Downlink: logicId ${header.logicId} not found, dropping response`);
      return;
    }

    // Use msgType as WsMsgCmd, payload is the raw protobuf body
    const msgCmd = header.msgType;
    const msgId = header.msgId;
    const flag = msgId > 0 ? MsgKind.Response : MsgKind.Push;

    // Encode as WS frame and send to client
    const wsFrame = this.codec.serializeBytes(msgCmd, payload, msgId, flag);
    this.transport.send(connId, wsFrame);
  }
}
