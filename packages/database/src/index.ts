/**
 * @packages/database - 数据库基础设施包
 *
 * 提供 PostgreSQL 连接管理、Drizzle ORM 集成和迁移支持
 */

// 客户端：createDatabase 工厂函数和类型
export { createDatabase, type Database, type DbClientConfig } from './client';

// 迁移：runMigrations 函数
export { runMigrations, type MigrateConfig } from './migrate';

// Schema：表定义和基础列
export * from './schema';

// CAS：乐观锁（Compare-And-Swap）工具函数和类型
export {
  casUpdate,
  casUpsert,
  type CasUpdateOptions,
  type CasUpsertOptions,
  type CasResult,
} from './cas';
