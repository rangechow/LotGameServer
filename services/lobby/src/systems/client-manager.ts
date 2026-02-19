import type { Logger } from '../../../../packages/logger/src';
import {
  MsgType,
  createHeader,
  create, toBinary,
  NotifyLogoutSchema,
} from '../../../../packages/protocol/src';
import { Player, type Database } from '../models/player';
import type { GatewayManager } from '../../../../packages/gateway-client/src';
import type { TcpClient } from '../../../../packages/network/src';

/** Heartbeat scan interval (ms) */
const HEARTBEAT_SCAN_INTERVAL_MS = 10_000;
/** Heartbeat timeout threshold (ms) */
const HEARTBEAT_TIMEOUT_MS = 90_000;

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
 * - Provides performLogout() for explicit logout flow
 * - Runs heartbeat timeout scan to detect stale connections
 */
export class ClientManager {
  private readonly config: ClientManagerConfig;
  private readonly logger: Logger;
  private readonly gatewayManager: GatewayManager;

  /** logicId -> Player (tracks all online players and their gateway assignments). */
  private readonly players = new Map<bigint, Player>();

  /** 可选的数据库实例，用于持久化玩家在线状态 */
  private readonly database?: Database;

  /** Heartbeat timeout scan timer */
  private heartbeatScanTimer?: ReturnType<typeof setInterval>;

  constructor(config: ClientManagerConfig, logger: Logger, gatewayManager: GatewayManager, database?: Database) {
    this.config = config;
    this.logger = logger;
    this.gatewayManager = gatewayManager;
    this.database = database;
  }

  /**
   * Register a client as online, with an already-constructed Player instance.
   * Used by loginHandler which provides a pre-loaded/created player.
   */
  async addClient(logicId: bigint, gatewayNodeId: number, player?: Player): Promise<void> {
    if (player) {
      // Use the provided player (from login handler)
      player.lastHeartbeatTime = Date.now();
      this.players.set(logicId, player);
this.logger.debug(__LOGSITE__, `玩家上线 (login): logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
      return;
    }

    // Fallback: legacy flow (CLIENT_CONNECTED without login)
    let newPlayer: Player;
    if (this.database) {
      const existingPlayer = await Player.load(this.database, logicId);
      if (existingPlayer) {
        newPlayer = Player.create({
          ...existingPlayer.data,
          gatewayNodeId,
        }, existingPlayer.version, this.database);
this.logger.debug(__LOGSITE__, `玩家重新上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
      } else {
        newPlayer = Player.create({ logicId, gatewayNodeId }, undefined, this.database);
this.logger.debug(__LOGSITE__, `新玩家上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
      }
    } else {
      newPlayer = Player.create({ logicId, gatewayNodeId });
this.logger.debug(__LOGSITE__, `玩家上线: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
    }

    newPlayer.lastHeartbeatTime = Date.now();
    this.players.set(logicId, newPlayer);

    // 异步持久化到数据库，不阻塞主流程
    if (this.database) {
      newPlayer.save().then((result) => {
        if (!result.success) {
this.logger.warn(__LOGSITE__, `CAS 版本冲突: logicId=${logicId}, currentVersion=${newPlayer.version}`);
        }
      }).catch((err) => {
this.logger.warn(__LOGSITE__, `数据库 upsert 玩家失败: logicId=${logicId}, err=${err}`);
      });
    }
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
      const offlinePlayer = player.setOffline();
      offlinePlayer.save().then((result) => {
        if (!result.success) {
this.logger.warn(__LOGSITE__, `CAS 版本冲突: logicId=${logicId}, currentVersion=${player.version}`);
        }
      }).catch((err) => {
this.logger.warn(__LOGSITE__, `数据库设置玩家离线失败: logicId=${logicId}, err=${err}`);
      });
    }
  }

  /**
   * Perform explicit logout for a player.
   * Removes the player from online list and sends NOTIFY_LOGOUT to the gateway.
   */
  async performLogout(logicId: bigint): Promise<void> {
    const player = this.players.get(logicId);
    if (!player) {
this.logger.warn(__LOGSITE__, `performLogout: player not found for logicId=${logicId}`);
      return;
    }

    const gatewayNodeId = player.gatewayNodeId;

    // Remove player from online list and persist offline state
    this.removeClient(logicId);

    // Send NOTIFY_LOGOUT to gateway
    const notifyBody = Buffer.from(toBinary(NotifyLogoutSchema, create(NotifyLogoutSchema, {
      logicId,
    })));
    const gatewayClient = this.gatewayManager.getGatewayClient(gatewayNodeId);
    if (gatewayClient) {
      gatewayClient.sendFrame(
        createHeader({
          msgType: MsgType.NOTIFY_LOGOUT,
          bodyLen: notifyBody.length,
          srcId: this.config.nodeId,
          destId: gatewayNodeId,
          logicId,
        }),
        notifyBody,
      );
this.logger.info(__LOGSITE__, `NOTIFY_LOGOUT sent: logicId=${logicId}, gatewayNodeId=${gatewayNodeId}`);
    } else {
this.logger.warn(__LOGSITE__, `performLogout: gateway client not found for nodeId=${gatewayNodeId}`);
    }
  }

  /** Returns the Player record for the given logicId, if online. */
  getClient(logicId: bigint): Player | undefined {
    return this.players.get(logicId);
  }

  /** Returns the number of online players. */
  get onlineCount(): number {
    return this.players.size;
  }

  /** Returns a TcpClient for the given gateway nodeId (convenience for login handler). */
  getGatewayClient(gatewayNodeId: number): TcpClient | undefined {
    return this.gatewayManager.getGatewayClient(gatewayNodeId);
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

  /**
   * Start heartbeat timeout scan timer.
   * Scans every HEARTBEAT_SCAN_INTERVAL_MS (10s) and logs out players
   * whose lastHeartbeatTime exceeds HEARTBEAT_TIMEOUT_MS (90s).
   */
  startHeartbeatScan(): void {
    if (this.heartbeatScanTimer) return;

    this.heartbeatScanTimer = setInterval(() => {
      const now = Date.now();
      const toLogout: bigint[] = [];

      for (const [logicId, player] of this.players) {
        if (player.lastHeartbeatTime > 0 && (now - player.lastHeartbeatTime) > HEARTBEAT_TIMEOUT_MS) {
this.logger.warn(__LOGSITE__, `Heartbeat timeout: logicId=${logicId}, lastHeartbeat=${now - player.lastHeartbeatTime}ms ago`);
          toLogout.push(logicId);
        }
      }

      for (const logicId of toLogout) {
        this.performLogout(logicId).catch((err) => {
this.logger.error(__LOGSITE__, `Failed to logout timed-out player logicId=${logicId}: ${err instanceof Error ? err.message : err}`);
        });
      }
    }, HEARTBEAT_SCAN_INTERVAL_MS);

this.logger.info(__LOGSITE__, `Heartbeat scan started: interval=${HEARTBEAT_SCAN_INTERVAL_MS}ms, timeout=${HEARTBEAT_TIMEOUT_MS}ms`);
  }

  /** Stop heartbeat scan timer. */
  stopHeartbeatScan(): void {
    if (this.heartbeatScanTimer) {
      clearInterval(this.heartbeatScanTimer);
      this.heartbeatScanTimer = undefined;
this.logger.info(__LOGSITE__, 'Heartbeat scan stopped');
    }
  }

  /** Clears all online player data. */
  clear(): void {
    this.players.clear();
  }
}
