import type { Logger } from '../../../../packages/logger/src';
import {
  createHeader,
} from '../../../../packages/protocol/src';
import type { Player } from '../models/player';
import type { GatewayManager } from '../../../../packages/gateway-client/src';

export interface ClientManagerConfig {
  nodeId: number;
}

/**
 * Manages online client state and provides push/broadcast utilities.
 *
 * Responsibilities:
 * - Tracks online players via a Map<logicId, Player>
 * - Provides pushTo() to send a message to a specific player via the correct gateway
 * - Provides broadcast() to send a message to all online players
 */
export class ClientManager {
  private readonly config: ClientManagerConfig;
  private readonly logger: Logger;
  private readonly gatewayManager: GatewayManager;

  /** logicId -> Player (tracks all online players and their gateway assignments). */
  private readonly players = new Map<bigint, Player>();

  constructor(config: ClientManagerConfig, logger: Logger, gatewayManager: GatewayManager) {
    this.config = config;
    this.logger = logger;
    this.gatewayManager = gatewayManager;
  }

  /** Registers a client as online, recording which gateway it is connected through. */
  addClient(logicId: bigint, gatewayNodeId: number): void {
    this.players.set(logicId, { logicId, gatewayNodeId });
  }

  /** Removes a client from the online set. */
  removeClient(logicId: bigint): void {
    this.players.delete(logicId);
  }

  /** Returns the Player record for the given logicId, if online. */
  getClient(logicId: bigint): Player | undefined {
    return this.players.get(logicId);
  }

  /** Returns the number of online players. */
  get onlineCount(): number {
    return this.players.size;
  }

  /**
   * Pushes a message to a specific player via the correct gateway.
   * Looks up which gateway the client is connected through and routes accordingly.
   */
  pushTo(logicId: bigint, msgType: number, payload: Buffer): void {
    const player = this.players.get(logicId);
    if (!player) {
this.logger.warn(__LOGSITE__, `Cannot push to logicId=${logicId}, player not found`);
      return;
    }
    const targetGateway = this.gatewayManager.getGatewayClient(player.gatewayNodeId);
    if (!targetGateway) {
this.logger.warn(__LOGSITE__, `Cannot push to logicId=${logicId}, gateway nodeId=${player.gatewayNodeId} not connected`);
      return;
    }
    targetGateway.sendFrame(
      createHeader({
        msgType,
        bodyLen: payload.length,
        logicId,
        srcId: this.config.nodeId,
        destId: player.gatewayNodeId,
      }),
      payload,
    );
  }

  /** Broadcasts a message to all online players. */
  broadcast(msgType: number, payload: Buffer): void {
    for (const logicId of this.players.keys()) {
      this.pushTo(logicId, msgType, payload);
    }
  }

  /** Clears all online player data. */
  clear(): void {
    this.players.clear();
  }
}
