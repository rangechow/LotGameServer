import { Pool, type PoolConfig } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';

/** 数据库配置接口 */
export interface DbClientConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  pool?: {
    min?: number;
    max?: number;
  };
}

/** 数据库实例，包含 drizzle ORM 实例和连接池管理 */
export interface Database {
  /** Drizzle ORM 实例 */
  db: NodePgDatabase;
  /** 底层 pg 连接池 */
  pool: Pool;
  /** 关闭连接池，释放所有连接 */
  close: () => Promise<void>;
}

/**
 * 创建数据库实例
 * @param config 数据库连接配置
 * @returns Database 实例，包含 drizzle ORM、连接池和关闭方法
 */
export function createDatabase(config: DbClientConfig): Database {
  const poolConfig: PoolConfig = {
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    min: config.pool?.min ?? 1,
    max: config.pool?.max ?? 5,
  };

  const pool = new Pool(poolConfig);
  const db = drizzle(pool);

  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}
