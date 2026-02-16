import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit 配置
 * 用于生成和管理数据库迁移文件
 *
 * 使用方式:
 *   npx drizzle-kit generate  - 生成迁移文件
 *   npx drizzle-kit migrate   - 执行迁移
 *   npx drizzle-kit studio    - 启动可视化管理界面
 */
export default defineConfig({
  // schema 文件路径
  schema: './packages/database/src/schema/index.ts',
  // 迁移文件输出目录
  out: './packages/database/drizzle',
  // 数据库方言
  dialect: 'postgresql',
  // 数据库连接配置（用于 drizzle-kit 命令行工具）
  dbCredentials: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'game_dev',
    user: process.env.DB_USER || 'dev',
    password: process.env.DB_PASSWORD || 'dev123',
  },
});
