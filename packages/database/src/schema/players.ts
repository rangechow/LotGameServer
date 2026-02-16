import { pgTable, bigint, customType } from 'drizzle-orm/pg-core';
import { baseColumns } from './base';

/**
 * 自定义 bytea 类型
 */
const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

/**
 * 玩家表 - 以 logicId 为主键，data 存储 protobuf 序列化数据
 */
export const players = pgTable('players', {
  /** 玩家逻辑ID（主键） */
  id: bigint('id', { mode: 'bigint' }).primaryKey(),
  /** protobuf 序列化后的玩家数据 */
  data: bytea('data').notNull(),
  ...baseColumns,
});
