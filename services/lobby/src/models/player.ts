import { create, toBinary, fromBinary, type MessageInitShape } from '@bufbuild/protobuf';
import { PlayerDataSchema, type PlayerData } from '../../../../packages/protocol/src/index';
import type { Database } from '../../../../packages/database/src';
import { casUpsert, casUpdate, type CasResult } from '../../../../packages/database/src';

export type { Database };
import { players } from '../../../../packages/database/src/schema';
import { eq } from 'drizzle-orm';

/**
 * Player 类 — 包装 protobuf 生成的 PlayerData
 *
 * - `data`: protobuf 持久化数据对象，序列化后存入数据库
 * - 类本身可持有不需要持久化的临时字段（如 lastHeartbeat 等）
 * - 新增 proto 字段后只需改 .proto 并重新生成，此类无需修改序列化逻辑
 * - 提供 load / save 方法封装数据库访问，外部无需直接接触 db
 */
export class Player {
  /** protobuf 持久化数据 */
  readonly data: PlayerData;

  // ---- 便捷访问器：直接透传 protobuf 字段 ----
  get logicId(): bigint { return this.data.logicId; }
  get gatewayNodeId(): number { return this.data.gatewayNodeId; }
  get uid(): bigint { return this.data.uid; }

  // ---- 临时字段（不会被持久化到数据库） ----

  /** 最后一次心跳时间戳（ms），运行时字段，不持久化 */
  lastHeartbeatTime: number = 0;

  /** 乐观锁版本号（运行时字段，不参与 protobuf 序列化） */
  private _version?: number;
  get version(): number | undefined { return this._version; }
  set version(v: number | undefined) { this._version = v; }

  /** 数据库实例引用（运行时持有，不参与序列化） */
  private _database?: Database;

  private constructor(data: PlayerData, version?: number, database?: Database) {
    this.data = data;
    this._version = version;
    this._database = database;
  }

  // ---- 工厂方法 ----

  /** 从初始化参数创建 Player 实例 */
  static create(init: MessageInitShape<typeof PlayerDataSchema>, version?: number, database?: Database): Player {
    return new Player(create(PlayerDataSchema, init), version, database);
  }

  /** 从 protobuf 二进制数据反序列化创建 Player 实例 */
  static fromBytes(buf: Uint8Array, version?: number): Player {
    const player = new Player(fromBinary(PlayerDataSchema, buf));
    player._version = version;
    return player;
  }

  // ---- 数据库访问 ----

  /** 从数据库加载玩家数据（按 logicId），不存在则返回 null */
  static async load(database: Database, logicId: bigint): Promise<Player | null> {
    const result = await database.db
      .select()
      .from(players)
      .where(eq(players.id, logicId))
      .limit(1);

    if (result.length === 0) {
      return null;
    }

    const row = result[0];
    const player = Player.fromBytes(row.data, row.version);
    player._database = database;
    return player;
  }

  /** 从数据库按 uid 加载玩家数据，不存在则返回 null */
  static async loadByUid(database: Database, uid: bigint): Promise<Player | null> {
    const result = await database.db
      .select()
      .from(players)
      .where(eq(players.uid, uid))
      .limit(1);

    if (result.length === 0) {
      return null;
    }

    const row = result[0];
    const player = Player.fromBytes(row.data, row.version);
    player._database = database;
    return player;
  }

  /** 使用 CAS 乐观锁保存玩家数据到数据库（新记录 INSERT，已有记录 version 校验 UPDATE） */
  async save(): Promise<CasResult> {
    if (!this._database) {
      throw new Error(`Player.save() 需要 database 实例: logicId=${this.logicId}`);
    }
    const data = this.toBytes();
    const result = await casUpsert({
      db: this._database.db,
      table: players,
      where: eq(players.id, this.logicId),
      currentVersion: this._version,
      values: { id: this.logicId, uid: this.uid || null, data },
      set: { data, uid: this.uid || null },
    });

    if (result.success) {
      this._version = result.newVersion;
    }

    return result;
  }

  /**
   * CAS 更新已有记录，使用 oldLogicId 定位 DB 行，同时将 id 更新为当前 logicId。
   * 适用于玩家重新登录时 logicId 发生变化的场景。
   */
  async saveAs(oldLogicId: bigint): Promise<CasResult> {
    if (!this._database) {
      throw new Error(`Player.saveAs() 需要 database 实例: logicId=${this.logicId}`);
    }
    if (this._version === undefined || this._version === 0) {
      throw new Error(`Player.saveAs() 需要有效的 currentVersion: logicId=${this.logicId}`);
    }
    const data = this.toBytes();
    const result = await casUpdate({
      db: this._database.db,
      table: players,
      where: eq(players.id, oldLogicId),
      currentVersion: this._version,
      set: { id: this.logicId, data, uid: this.uid || null },
    });

    if (result.success) {
      this._version = result.newVersion;
    }

    return result;
  }

  // ---- 序列化 ----

  /** 将持久化数据序列化为 protobuf bytes（用于存入数据库） */
  toBytes(): Buffer {
    return Buffer.from(toBinary(PlayerDataSchema, this.data));
  }

  // ---- 业务方法 ----

  /** 判断该玩家是否在指定网关上 */
  isOnGateway(nodeId: number): boolean {
    return this.data.gatewayNodeId === nodeId;
  }

  /** 判断玩家是否在线（gatewayNodeId > 0 表示在线） */
  isOnline(): boolean {
    return this.data.gatewayNodeId > 0;
  }

  /** 创建一个离线版本的 Player 实例（gatewayNodeId = 0） */
  setOffline(): Player {
    return new Player({
      ...this.data,
      gatewayNodeId: 0,
    }, this._version, this._database);
  }
}
