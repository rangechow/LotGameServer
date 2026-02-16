import type { Logger } from '../../../../packages/logger/src';
import {
  createHeader,
} from '../../../../packages/protocol/src';
import { Player } from '../models/player';
import type { GatewayManager } from '../../../../packages/gateway-client/src';
import type { Database } from '../../../../packages/database/src';
import { players } from '../../../../packages/database/src/schema';
import { eq } from 'drizzle-orm';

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

  /** 可选的数据库实例，用于持久化玩家在线状态 */
  private readonly database?: Database;

  constructor(config: ClientManagerConfig, logger: Logger, gatewayManager: GatewayManager, database?: Database) {
    this.config = config;
    this.logger = logger;
    this.gatewayManager = gatewayManager;
    this.database = database;
  }

  /** 注册客户端上线，记录其连接的网关节点。如果有数据库实例则异步持久化。 */
  addClient(logicId: bigint, gatewayNodeId: number): void {
    const player = Player.create({ logicId, gatewayNodeId });
    this.players.set(logicId, player);
    this.logger.debug(__LOGSITE__, `玩家上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
    // 异步持久化到数据库，不阻塞主流程
    if (this.database) {
      this.upsertPlayer(player).catch((err) => {
        this.logger.warn(__LOGSITE__, `数据库 upsert 玩家失败: logicId=${logicId}, err=${err}`);
      });
    }
  }

  /** 异步 upsert 玩家记录到数据库（KV 模式：id + protobuf bytes） */
  private async upsertPlayer(player: Player): Promise<void> {
    const data = player.toBytes();
    this.logger.debug(__LOGSITE__, `写入玩家数据: logicId=${player.logicId}, dataLen=${data.length} bytes`);
    await this.database!.db
      .insert(players)
      .values({
        id: player.logicId,
        data,
      })
      .onConflictDoUpdate({
        target: players.id,
        set: {
          data,
        },
      });
  }

  /** 移除客户端下线记录。如果有数据库实例则异步从数据库删除。 */
  removeClient(logicId: bigint): void {
    this.players.delete(logicId);
    this.logger.debug(__LOGSITE__, `玩家下线: logicId=${logicId}`);
    // 异步从数据库删除，不阻塞主流程
    if (this.database) {
      this.deletePlayer(logicId).catch((err) => {
        this.logger.warn(__LOGSITE__, `数据库删除玩家失败: logicId=${logicId}, err=${err}`);
      });
    }
  }

  /** 异步从数据库删除玩家记录 */
  private async deletePlayer(logicId: bigint): Promise<void> {
    this.logger.debug(__LOGSITE__, `从数据库删除玩家数据: logicId=${logicId}`);
    await this.database!.db
      .delete(players)
      .where(eq(players.id, logicId));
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
