## ADDED Requirements

### Requirement: 建表标准 — 所有表必须包含 version 列

所有数据库表定义 SHALL 包含 `version` integer 列，作为乐观锁版本号。`packages/database/src/schema/base.ts` SHALL 导出 `baseColumns` 对象，包含 `version` 列定义（`integer NOT NULL DEFAULT 1`）。建表时 SHALL 通过展开 `...baseColumns` 引入 version 列。

#### Scenario: baseColumns 定义

- **WHEN** 检查 `packages/database/src/schema/base.ts`
- **THEN** SHALL 导出 `baseColumns` 对象
- **AND** `baseColumns.version` SHALL 为 `integer('version').notNull().default(1)`

#### Scenario: 新建表使用 baseColumns

- **WHEN** 定义新的数据库表 schema
- **THEN** SHALL 在 `pgTable` 列定义中展开 `...baseColumns`
- **AND** 表 SHALL 自动包含 `version` integer 列，默认值为 1

#### Scenario: 现有 players 表使用 baseColumns

- **WHEN** 检查 `packages/database/src/schema/players.ts`
- **THEN** players 表定义 SHALL 包含 `...baseColumns`
- **AND** 表 SHALL 具有 `id`、`data`、`version` 三个列

### Requirement: 数据库迁移 — players 表添加 version 列

SHALL 提供 Drizzle 迁移文件为现有 `players` 表添加 `version` 列。迁移 SHALL 是非破坏性的，现有记录自动获得默认值 1。

#### Scenario: 迁移文件内容

- **WHEN** 执行迁移 `0002_add-version-column.sql`
- **THEN** SHALL 执行 `ALTER TABLE "players" ADD COLUMN "version" integer NOT NULL DEFAULT 1`
- **AND** 现有记录的 `version` 值 SHALL 为 1

#### Scenario: 迁移可在线执行

- **WHEN** 数据库中已有 players 记录
- **THEN** 迁移 SHALL 不锁表、不重写数据（PostgreSQL 11+ `ADD COLUMN ... DEFAULT` 即时操作）

### Requirement: CAS update helper

`packages/database/src/cas.ts` SHALL 导出通用的 CAS（Compare-And-Swap）update 函数 `casUpdate`，基于 version 字段实现乐观锁更新。

#### Scenario: CAS 更新成功

- **WHEN** 调用 `casUpdate` 且传入的 `currentVersion` 与数据库中行的 version 匹配
- **THEN** SHALL 执行 `UPDATE ... SET ...fields, version = currentVersion + 1 WHERE ...condition AND version = currentVersion`
- **AND** SHALL 返回 `{ success: true, newVersion: currentVersion + 1 }`

#### Scenario: CAS 更新版本冲突

- **WHEN** 调用 `casUpdate` 且传入的 `currentVersion` 与数据库中行的 version 不匹配
- **THEN** affected rows SHALL 为 0
- **AND** SHALL 返回 `{ success: false, newVersion: 0 }`

#### Scenario: CAS 更新目标不存在

- **WHEN** 调用 `casUpdate` 且 WHERE 条件匹配不到任何行（记录不存在）
- **THEN** affected rows SHALL 为 0
- **AND** SHALL 返回 `{ success: false, newVersion: 0 }`

#### Scenario: CAS 不内置重试

- **WHEN** CAS 更新因版本冲突失败
- **THEN** `casUpdate` SHALL 不自动重试
- **AND** 重试逻辑 SHALL 由调用方根据业务需求实现

### Requirement: CAS upsert helper

`packages/database/src/cas.ts` SHALL 导出 `casUpsert` 函数，处理"存在则 CAS 更新，不存在则插入"的场景。

#### Scenario: casUpsert 记录已存在且 version 匹配

- **WHEN** 调用 `casUpsert` 且目标记录存在且 `currentVersion` 匹配
- **THEN** SHALL 执行 CAS update（version + 1）
- **AND** SHALL 返回 `{ success: true, newVersion: currentVersion + 1 }`

#### Scenario: casUpsert 记录不存在

- **WHEN** 调用 `casUpsert` 且目标记录不存在（`currentVersion` 为 undefined 或 0）
- **THEN** SHALL 执行 INSERT，version 使用默认值 1
- **AND** SHALL 返回 `{ success: true, newVersion: 1 }`

#### Scenario: casUpsert 版本冲突

- **WHEN** 调用 `casUpsert` 且目标记录存在但 `currentVersion` 不匹配
- **THEN** SHALL 返回 `{ success: false, newVersion: 0 }`

### Requirement: database 包导出

`packages/database/src/index.ts` SHALL 导出 CAS helper 函数和 baseColumns。

#### Scenario: 导出 CAS 模块

- **WHEN** 检查 `packages/database/src/index.ts`
- **THEN** SHALL 导出 `casUpdate` 和 `casUpsert` 函数及其类型
- **AND** SHALL 导出 `baseColumns` 从 schema/base
