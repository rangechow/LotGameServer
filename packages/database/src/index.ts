/**
 * @packages/database - 数据库基础设施包
 *
 * 提供 PostgreSQL 连接管理、Drizzle ORM 集成和迁移支持
 */

// 客户端：createDatabase 工厂函数和类型
export { createDatabase, type Database, type DbClientConfig } from './client';

// 迁移：runMigrations 函数
export { runMigrations, type MigrateConfig } from './migrate';

// Schema：表定义（当前为空，后续添加业务表）
export * from './schema';
