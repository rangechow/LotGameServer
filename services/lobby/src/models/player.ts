import { create, toBinary, fromBinary, type MessageInitShape } from '@bufbuild/protobuf';
import { PlayerDataSchema, type PlayerData } from '@packages/protocol/src/index';

/**
 * Player 类 — 包装 protobuf 生成的 PlayerData
 *
 * - `data`: protobuf 持久化数据对象，序列化后存入数据库
 * - 类本身可持有不需要持久化的临时字段（如 lastHeartbeat 等）
 * - 新增 proto 字段后只需改 .proto 并重新生成，此类无需修改序列化逻辑
 */
export class Player {
  /** protobuf 持久化数据 */
  readonly data: PlayerData;

  // ---- 便捷访问器：直接透传 protobuf 字段 ----
  get logicId(): bigint { return this.data.logicId; }
  get gatewayNodeId(): number { return this.data.gatewayNodeId; }

  // ---- 临时字段（不会被持久化到数据库） ----
  // 示例：lastHeartbeat、连接时间等运行时状态
  // lastHeartbeat?: number;

  private constructor(data: PlayerData) {
    this.data = data;
  }

  // ---- 工厂方法 ----

  /** 从初始化参数创建 Player 实例 */
  static create(init: MessageInitShape<typeof PlayerDataSchema>): Player {
    return new Player(create(PlayerDataSchema, init));
  }

  /** 从 protobuf 二进制数据反序列化创建 Player 实例 */
  static fromBytes(buf: Uint8Array): Player {
    return new Player(fromBinary(PlayerDataSchema, buf));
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
    });
  }
}
