import {
  MsgType, createHeader,
} from '../../../../packages/protocol/src';
import type { TcpServer } from '../../../../packages/network/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { Logger } from '../../../../packages/logger/src';

/**
 * Manages the bidirectional mapping between WebSocket connectionIds (strings
 * from NetworkServerModule) and logicIds (bigint values used on the internal
 * TCP bus). Also broadcasts client lifecycle events to all registered backend
 * service instances.
 */
export class ClientConnection {
  private nextLogicId = 1n;
  private readonly logicIdByConnId = new Map<string, bigint>();
  private readonly connIdByLogicId = new Map<bigint, string>();

  private readonly nodeId: number;
  private readonly logger: Logger;
  private readonly internalServer: TcpServer;
  private readonly registry: ServiceRegistry;

  constructor(
    config: { nodeId: number },
    logger: Logger,
    internalServer: TcpServer,
    registry: ServiceRegistry,
  ) {
    this.nodeId = config.nodeId;
    this.logger = logger;
    this.internalServer = internalServer;
    this.registry = registry;
  }

  /**
   * Allocate a logicId for a new client connection, set up bidirectional
   * mappings, and broadcast CLIENT_CONNECTED to all registered backend
   * services.
   *
   * @param connectionId - WebSocket connection identifier from NetworkServerModule
   * @returns The allocated logicId
   */
  handleConnection(connectionId: string): bigint {
    const logicId = this.allocLogicId();
    this.logicIdByConnId.set(connectionId, logicId);
    this.connIdByLogicId.set(logicId, connectionId);
this.logger.info(__LOGSITE__, `Client connected: connId=${connectionId}, logicId=${logicId}`);

    this.broadcastClientEvent(MsgType.CLIENT_CONNECTED, logicId);
    return logicId;
  }

  /**
   * Clean up bidirectional mappings for a disconnected client and broadcast
   * CLIENT_DISCONNECTED to all registered backend services.
   *
   * @param connectionId - WebSocket connection identifier from NetworkServerModule
   */
  handleDisconnection(connectionId: string): void {
    const logicId = this.logicIdByConnId.get(connectionId);
    if (logicId !== undefined) {
      this.logicIdByConnId.delete(connectionId);
      this.connIdByLogicId.delete(logicId);
this.logger.info(__LOGSITE__, `Client disconnected: connId=${connectionId}, logicId=${logicId}`);

      this.broadcastClientEvent(MsgType.CLIENT_DISCONNECTED, logicId);
    }
  }

  /**
   * Look up the logicId assigned to a given WebSocket connectionId.
   */
  getLogicId(connectionId: string): bigint | undefined {
    return this.logicIdByConnId.get(connectionId);
  }

  /**
   * Look up the WebSocket connectionId mapped to a given logicId.
   */
  getConnectionId(logicId: bigint): string | undefined {
    return this.connIdByLogicId.get(logicId);
  }

  // ── Private helpers ──────────────────────────────────────────────────

  private allocLogicId(): bigint {
    return this.nextLogicId++;
  }

  /**
   * Broadcast a client lifecycle event (CONNECTED / DISCONNECTED) to every
   * registered backend service instance.
   */
  private broadcastClientEvent(msgType: number, logicId: bigint): void {
    const allPeers = this.registry.getAllPeerIds();
    if (allPeers.length === 0) return;

    const body = Buffer.alloc(0);
    const header = createHeader({
      msgType,
      bodyLen: body.length,
      srcId: this.nodeId,
      logicId,
    });

    for (const peerId of allPeers) {
      this.internalServer.sendFrame(peerId, header, body);
    }
  }
}
