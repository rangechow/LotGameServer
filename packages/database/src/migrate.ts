import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as path from 'path';

/** Migration 配置接口 */
export interface MigrateConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

/**
 * 执行数据库迁移
 * @param config 数据库连接配置
 * @param migrationsFolder 迁移文件目录（默认为 packages/database/drizzle）
 */
export async function runMigrations(
  config: MigrateConfig,
  migrationsFolder?: string,
): Promise<void> {
  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
  });

  const db = drizzle(pool);

  const folder = migrationsFolder ?? path.resolve(__dirname, '../../drizzle');

  console.log(`[migrate] 开始执行数据库迁移，目录: ${folder}`);

  try {
    await migrate(db, { migrationsFolder: folder });
    console.log('[migrate] 数据库迁移完成');
  } catch (err) {
    console.error('[migrate] 数据库迁移失败:', err);
    throw err;
  } finally {
    await pool.end();
  }
}

/**
 * 命令行入口：从环境变量读取配置并执行迁移
 * 使用方式: npx ts-node packages/database/src/migrate.ts
 */
async function main(): Promise<void> {
  const config: MigrateConfig = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'game_dev',
    user: process.env.DB_USER || 'dev',
    password: process.env.DB_PASSWORD || 'dev123',
  };

  await runMigrations(config);
}

// 仅在直接运行时执行
if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
