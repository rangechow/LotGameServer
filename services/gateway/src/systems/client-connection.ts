import {
  MsgType, createHeader,
} from '../../../../packages/protocol/src';
import type { TcpServer } from '../../../../packages/network/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { Logger } from '../../../../packages/logger/src';
import { SessionState, type ClientSession } from '../models/client-session';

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
  private readonly sessionByLogicId = new Map<bigint, ClientSession>();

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
   * mappings, create a ClientSession (state=Authenticated in dev mode),
   * and route CLIENT_CONNECTED to the appropriate backend service instance
   * per service type via consistent hashing.
   *
   * @param connectionId - WebSocket connection identifier from NetworkServerModule
   * @returns The allocated logicId
   */
  handleConnection(connectionId: string): bigint {
    const logicId = this.allocLogicId();
    this.logicIdByConnId.set(connectionId, logicId);
    this.connIdByLogicId.set(logicId, connectionId);

    // Create session with state=Authenticated (dev mode: skip auth)
    const session: ClientSession = {
      connectionId,
      logicId,
      state: SessionState.Authenticated,
    };
    this.sessionByLogicId.set(logicId, session);

this.logger.info(__LOGSITE__, `Client connected: connId=${connectionId}, logicId=${logicId}, state=${session.state}`);

    this.routeClientEvent(MsgType.CLIENT_CONNECTED, logicId);
    return logicId;
  }

  /**
   * Clean up bidirectional mappings and session for a disconnected client,
   * and route CLIENT_DISCONNECTED to the appropriate backend service instance
   * per service type via consistent hashing.
   *
   * @param connectionId - WebSocket connection identifier from NetworkServerModule
   */
  handleDisconnection(connectionId: string): void {
    const logicId = this.logicIdByConnId.get(connectionId);
    if (logicId !== undefined) {
      this.logicIdByConnId.delete(connectionId);
      this.connIdByLogicId.delete(logicId);

      // Clean up session and its timers
      const session = this.sessionByLogicId.get(logicId);
      if (session) {
        if (session.disconnectTimer) {
          clearTimeout(session.disconnectTimer);
          session.disconnectTimer = undefined;
        }
        session.state = SessionState.Disconnected;
        this.sessionByLogicId.delete(logicId);
      }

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

  /**
   * Get the session associated with a given logicId.
   */
  getSession(logicId: bigint): ClientSession | undefined {
    return this.sessionByLogicId.get(logicId);
  }

  /**
   * Update the session state for a given logicId.
   * Optionally sets the uid on the session (e.g., on login success).
   */
  updateSessionState(logicId: bigint, state: SessionState, uid?: bigint): void {
    const session = this.sessionByLogicId.get(logicId);
    if (!session) {
this.logger.warn(__LOGSITE__, `Cannot update session state: logicId=${logicId} not found`);
      return;
    }
    const oldState = session.state;
    session.state = state;
    if (uid !== undefined) {
      session.uid = uid;
    }
this.logger.debug(__LOGSITE__, `Session state: logicId=${logicId}, ${oldState} -> ${state}`);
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
