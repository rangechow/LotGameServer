import {
  MsgType, createHeader,
} from '../../../../packages/protocol/src';
import type { TcpServer } from '../../../../packages/network/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { Logger } from '../../../../packages/logger/src';

/**
 * Manages the bidirectional mapping between WebSocket connectionIds (strings
 * from NetworkServerModule) and logicIds (bigint values used on the internal
 * TCP bus). Also routes client lifecycle events to the appropriate backend
 * service instance via consistent hashing (one instance per service type).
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
   * mappings, and route CLIENT_CONNECTED to the appropriate backend service
   * instance per service type via consistent hashing.
   *
   * @param connectionId - WebSocket connection identifier from NetworkServerModule
   * @returns The allocated logicId
   */
  handleConnection(connectionId: string): bigint {
    const logicId = this.allocLogicId();
    this.logicIdByConnId.set(connectionId, logicId);
    this.connIdByLogicId.set(logicId, connectionId);
this.logger.info(__LOGSITE__, `Client connected: connId=${connectionId}, logicId=${logicId}`);

    this.routeClientEvent(MsgType.CLIENT_CONNECTED, logicId);
    return logicId;
  }

  /**
   * Clean up bidirectional mappings for a disconnected client and route
   * CLIENT_DISCONNECTED to the appropriate backend service instance per
   * service type via consistent hashing.
   *
   * @param connectionId - WebSocket connection identifier from NetworkServerModule
   */
  handleDisconnection(connectionId: string): void {
    const logicId = this.logicIdByConnId.get(connectionId);
    if (logicId !== undefined) {
      this.logicIdByConnId.delete(connectionId);
      this.connIdByLogicId.delete(logicId);
this.logger.info(__LOGSITE__, `Client disconnected: connId=${connectionId}, logicId=${logicId}`);

      this.routeClientEvent(MsgType.CLIENT_DISCONNECTED, logicId);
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
   * Route a client lifecycle event (CONNECTED / DISCONNECTED) to exactly one
   * backend service instance per service type using consistent hashing on
   * logicId. This ensures the lifecycle event reaches the same instance that
   * will handle the player's business messages (as determined by UplinkRouter).
   */
  private routeClientEvent(msgType: number, logicId: bigint): void {
    const serviceTypes = this.registry.getAllServiceTypes();
    if (serviceTypes.length === 0) return;

    const body = Buffer.alloc(0);
    const header = createHeader({
      msgType,
      bodyLen: body.length,
      srcId: this.nodeId,
      logicId,
    });

    const hashKey = logicId.toString();

    for (const serviceType of serviceTypes) {
      const pool = this.registry.getServicePool(serviceType);
      if (!pool || pool.size === 0) continue;

      const peerId = pool.getNode(hashKey);
      if (!peerId) continue;

      this.internalServer.sendFrame(peerId, header, body);
    }
  }
}
