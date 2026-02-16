import { type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { type SQL, sql, and, eq } from 'drizzle-orm';
import { type PgTable, type PgColumn } from 'drizzle-orm/pg-core';

/**
 * CAS (Compare-And-Swap) 更新选项
 */
export interface CasUpdateOptions {
  /** Drizzle ORM 数据库实例 */
  db: NodePgDatabase;
  /** 目标表（必须包含 baseColumns 中的 version 字段） */
  table: PgTable & { version: PgColumn };
  /** 主键匹配条件（例如 eq(players.id, logicId)） */
  where: SQL;
  /** 当前期望的版本号 */
  currentVersion: number;
  /** 需要更新的字段集合（不含 version，version 由 CAS 自动管理） */
  set: Record<string, unknown>;
}

/**
 * CAS (Compare-And-Swap) Upsert 选项
 */
export interface CasUpsertOptions {
  /** Drizzle ORM 数据库实例 */
  db: NodePgDatabase;
  /** 目标表（必须包含 baseColumns 中的 version 字段） */
  table: PgTable & { version: PgColumn };
  /** 主键匹配条件（例如 eq(players.id, logicId)） */
  where: SQL;
  /** 当前期望的版本号，undefined 或 0 表示新记录（INSERT） */
  currentVersion: number | undefined;
  /** INSERT 时使用的完整字段集合 */
  values: Record<string, unknown>;
  /** UPDATE 时需要更新的字段集合（不含 version） */
  set: Record<string, unknown>;
}

/**
 * CAS 操作结果
 */
export interface CasResult {
  /** 操作是否成功（版本匹配且写入完成） */
  success: boolean;
  /** 写入后的新版本号，失败时为 0 */
  newVersion: number;
}

/**
 * 基于版本号的乐观锁更新（Compare-And-Swap）
 *
 * 执行 UPDATE ... SET fields, version = currentVersion + 1 WHERE ... AND version = currentVersion
 * 如果 version 不匹配（被其他进程修改），则 rowCount = 0，返回失败。
 *
 * @param options CAS 更新选项
 * @returns CasResult 表示操作是否成功及新版本号
 */
export async function casUpdate(options: CasUpdateOptions): Promise<CasResult> {
  const { db, table, where, currentVersion, set } = options;
  const newVersion = currentVersion + 1;

  const result = await db
    .update(table)
    .set({ ...set, version: newVersion })
    .where(and(where, eq(table.version, currentVersion)));

  const rowCount = (result as unknown as { rowCount: number }).rowCount ?? 0;

  if (rowCount === 0) {
    return { success: false, newVersion: 0 };
  }

  return { success: true, newVersion };
}

/**
 * 基于版本号的乐观锁 Upsert（INSERT 或 CAS UPDATE）
 *
 * - 当 currentVersion 为 undefined 或 0 时，执行 INSERT（version 使用默认值 1）
 * - 否则执行 casUpdate 进行版本校验更新
 *
 * @param options CAS Upsert 选项
 * @returns CasResult 表示操作是否成功及新版本号
 */
export async function casUpsert(options: CasUpsertOptions): Promise<CasResult> {
  const { db, table, where, currentVersion, values, set } = options;

  // 新记录：直接 INSERT，version 使用 DEFAULT 1
  if (currentVersion === undefined || currentVersion === 0) {
    await db.insert(table).values(values);
    return { success: true, newVersion: 1 };
  }

  // 已有记录：执行 CAS UPDATE
  return casUpdate({ db, table, where, currentVersion, set });
}
