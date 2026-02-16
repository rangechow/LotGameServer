import { integer } from 'drizzle-orm/pg-core';

/**
 * 基础列定义 - 所有业务表共享的公共字段
 * 包含 version 字段用于乐观锁（CAS）并发控制
 */
export const baseColumns = {
  /** 乐观锁版本号，每次更新自增 */
  version: integer('version').notNull().default(1),
};
