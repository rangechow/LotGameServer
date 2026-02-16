## Context

当前数据层使用 PostgreSQL + Drizzle ORM，采用 KV 模式存储（`id` bigint PK + `data` bytea）。`ClientManager` 通过 `INSERT ... ON CONFLICT DO UPDATE` 直接覆盖写入，没有并发控制。项目已有 Drizzle 迁移体系（`packages/database/drizzle/`），通过 `runMigrations()` 执行。

数据库表目前只有 `players` 一张，但随着业务扩展会增加更多表。需要在基础设施层面建立乐观锁规范，而非逐表临时添加。

## Goals / Non-Goals

**Goals:**
- 在 `packages/database` 中建立建表标准：所有表必须包含 `version` 列
- 提供 base columns helper，新建表时自动包含 `version` 列
- 提供通用的 CAS update helper，支持 version 校验和自动重试
- 为现有 `players` 表添加 `version` 列的迁移
- 改造 `ClientManager` 使用乐观锁写入

**Non-Goals:**
- 不实现悲观锁（`SELECT FOR UPDATE`）
- 不改变 KV 存储模式本身
- 不在本次变更中引入分布式锁（Redis lock 等）
- 不修改读操作逻辑（读不需要锁）

## Decisions

### Decision 1: version 列设计

在数据库层面新增 `version` integer 列，`NOT NULL DEFAULT 1`。

- 选择 `integer` 而非 `bigint`：单行数据不可能被更新 20 亿次，integer 足够且节省空间
- 默认值 1（而非 0）：区分"从未写入过"和"已初始化"
- 列定义在 schema 的 base columns helper 中，所有表复用

**替代方案考虑：**
- 使用 `updated_at` 时间戳做乐观锁：精度不够，同毫秒并发无法区分，放弃
- 使用 PostgreSQL `xmin` 系统列：不可跨事务持久化，且 Drizzle 不直接支持，放弃

### Decision 2: base columns helper

在 `packages/database/src/schema/base.ts` 中导出 `baseColumns` 对象：

```ts
export const baseColumns = {
  version: integer('version').notNull().default(1),
};
```

建表时展开使用：

```ts
export const players = pgTable('players', {
  id: bigint('id', { mode: 'bigint' }).primaryKey(),
  data: bytea('data').notNull(),
  ...baseColumns,
});
```

这确保所有表定义包含 version 列，且统一默认值和类型。

### Decision 3: CAS update helper

在 `packages/database/src/cas.ts` 中提供通用 CAS update 函数：

```ts
export interface CasUpdateOptions<T> {
  db: NodePgDatabase;
  table: PgTable;                    // Drizzle 表定义
  where: SQL;                        // 主键匹配条件（不含 version）
  currentVersion: number;            // 当前持有的 version
  set: Record<string, unknown>;      // 要更新的字段（不含 version）
}

export interface CasResult {
  success: boolean;
  newVersion: number;
}
```

核心逻辑：
1. 执行 `UPDATE table SET ...fields, version = currentVersion + 1 WHERE ...pk AND version = currentVersion`
2. 检查 affected rows：1 = 成功，0 = 版本冲突
3. 返回 `{ success, newVersion }`

不在 helper 内做重试——重试需要 reload 数据并重新计算，这是业务逻辑，由调用方负责。

**替代方案考虑：**
- helper 内置自动重试 + reload 回调：增加 API 复杂度，且不同业务的 reload 逻辑差异大，放弃
- 使用 PostgreSQL `RETURNING` 子句：可以用 `RETURNING version` 确认更新后的 version，采纳

### Decision 4: INSERT 场景处理

新记录插入时 version 自动为默认值 1（由 `DEFAULT 1` 保证）。`INSERT ... ON CONFLICT DO UPDATE` 场景下：

- INSERT 部分：不指定 version，使用 DEFAULT 1
- ON CONFLICT DO UPDATE 部分：需要带 version 条件检查

由于 Drizzle 的 `onConflictDoUpdate` 不支持在 SET 子句中添加 WHERE 条件来做 CAS，对于 upsert 场景改为分步操作：
1. 先尝试 CAS update（带 version 校验）
2. 若 affected rows = 0，判断是记录不存在还是 version 冲突
3. 记录不存在则 INSERT，version 冲突则 reload 重试

### Decision 5: ClientManager 改造

- `loadPlayer` 返回值需要包含 `version` 信息
- `version` 存储在数据库列中，不放入 protobuf data（version 是数据层关注点，不是业务数据）
- `Player` 类新增可选的 `version` 字段（运行时携带，不序列化到 protobuf）
- `upsertPlayer` 和 `setPlayerOffline` 改用 CAS helper
- 失败时记录 warn 日志，不做自动重试（当前场景是 fire-and-forget 异步写入，重试收益有限）

### Decision 6: 迁移策略

新增一个 Drizzle 迁移文件 `0002_add-version-column.sql`：

```sql
ALTER TABLE "players" ADD COLUMN "version" integer NOT NULL DEFAULT 1;
```

现有记录自动获得 version = 1。此迁移是非破坏性的（纯加列），可在线执行。

## Risks / Trade-offs

- **[CAS 失败率]** → 当前场景下同一玩家被多实例同时写入的概率低，CAS 失败时记 warn 日志即可；后续如果出现高频冲突再引入重试
- **[upsert 拆分为两步]** → 比单条 upsert 多一次数据库交互，但获得了并发安全保障；可以通过 PostgreSQL `DO UPDATE ... WHERE` raw SQL 优化，但先用简单方案
- **[version 不在 protobuf 中]** → version 只存在于数据库列和 Player 运行时字段，protobuf 序列化/反序列化不受影响，但需要确保 loadPlayer 时正确读取 version
- **[迁移兼容性]** → `ALTER TABLE ADD COLUMN ... DEFAULT` 在 PostgreSQL 11+ 是即时操作（不锁表不重写），无风险
