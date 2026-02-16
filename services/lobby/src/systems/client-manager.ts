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
  async addClient(logicId: bigint, gatewayNodeId: number): Promise<void> {
    // 先尝试从数据库加载玩家
    let player: Player;
    if (this.database) {
      const existingPlayer = await this.loadPlayer(logicId);
      if (existingPlayer) {
        // 玩家已存在，更新 gatewayNodeId
        player = Player.create({
          ...existingPlayer.data,
          gatewayNodeId,
        });
        this.logger.debug(__LOGSITE__, `玩家重新上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}, previousGateway=${existingPlayer.gatewayNodeId}`);
      } else {
        // 玩家不存在，创建新玩家
        player = Player.create({ logicId, gatewayNodeId });
        this.logger.debug(__LOGSITE__, `新玩家上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
      }
    } else {
      // 无数据库，直接创建
      player = Player.create({ logicId, gatewayNodeId });
      this.logger.debug(__LOGSITE__, `玩家上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
    }

    this.players.set(logicId, player);

    // 异步持久化到数据库，不阻塞主流程
    if (this.database) {
      this.upsertPlayer(player).catch((err) => {
        this.logger.warn(__LOGSITE__, `数据库 upsert 玩家失败: logicId=${logicId}, err=${err}`);
      });
    }
  }

  /** 从数据库加载玩家数据 */
  private async loadPlayer(logicId: bigint): Promise<Player | null> {
    const result = await this.database!.db
      .select()
      .from(players)
      .where(eq(players.id, logicId))
      .limit(1);

    if (result.length === 0) {
      this.logger.debug(__LOGSITE__, `数据库中未找到玩家: logicId=${logicId}`);
      return null;
    }

    const row = result[0];
    const player = Player.fromBytes(row.data);
    this.logger.debug(__LOGSITE__, `从数据库加载玩家: logicId=${logicId}, gatewayNodeId=${player.gatewayNodeId}, dataLen=${row.data.length} bytes`);
    return player;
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

  /** 移除客户端下线记录，将玩家 gatewayNodeId 设置为 0 表示离线。如果有数据库实例则异步持久化。 */
  removeClient(logicId: bigint): void {
    const player = this.players.get(logicId);
    if (!player) {
      return;
    }
    this.players.delete(logicId);
    this.logger.debug(__LOGSITE__, `玩家下线: logicId=${logicId}`);
    // 异步更新数据库，将 gatewayNodeId 设置为 0
    if (this.database) {
      this.setPlayerOffline(player).catch((err) => {
        this.logger.warn(__LOGSITE__, `数据库设置玩家离线失败: logicId=${logicId}, err=${err}`);
      });
    }
  }

  /** 异步将玩家设置为离线状态（gatewayNodeId = 0） */
  private async setPlayerOffline(player: Player): Promise<void> {
    const offlinePlayer = player.setOffline();
    const data = offlinePlayer.toBytes();
    this.logger.debug(__LOGSITE__, `设置玩家离线: logicId=${player.logicId}, dataLen=${data.length} bytes`);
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
