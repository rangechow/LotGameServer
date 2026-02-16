## 1. Schema 基础设施

- [x] 1.1 创建 `packages/database/src/schema/base.ts`，导出 `baseColumns` 对象（含 `version: integer('version').notNull().default(1)`）
- [x] 1.2 修改 `packages/database/src/schema/players.ts`，引入 `...baseColumns` 展开到 players 表定义中
- [x] 1.3 更新 `packages/database/src/schema/index.ts`，导出 `baseColumns`

## 2. 数据库迁移

- [x] 2.1 创建迁移文件 `packages/database/drizzle/0002_add-version-column.sql`：`ALTER TABLE "players" ADD COLUMN "version" integer NOT NULL DEFAULT 1`
- [x] 2.2 更新 `packages/database/drizzle/meta/_journal.json`，添加 idx=2 迁移条目
- [x] 2.3 创建 `packages/database/drizzle/meta/0002_snapshot.json`，反映包含 version 列的 schema

## 3. CAS Helper

- [x] 3.1 创建 `packages/database/src/cas.ts`，定义 `CasUpdateOptions`、`CasUpsertOptions`、`CasResult` 接口
- [x] 3.2 实现 `casUpdate` 函数：执行带 `WHERE version = currentVersion` 的 UPDATE，version + 1，返回 `CasResult`
- [x] 3.3 实现 `casUpsert` 函数：currentVersion 为 undefined/0 时 INSERT，否则执行 casUpdate，冲突返回 `{ success: false }`
- [x] 3.4 更新 `packages/database/src/index.ts`，导出 `casUpdate`、`casUpsert` 及相关类型，导出 `baseColumns`

## 4. Player 模型改造

- [x] 4.1 修改 `services/lobby/src/models/player.ts`，Player 类新增可选 `version?: number` 字段（不参与 protobuf 序列化）
- [x] 4.2 新增静态工厂方法 `Player.fromBytesWithVersion(buf, version)` 或修改 `fromBytes` 支持传入 version

## 5. ClientManager 改造

- [x] 5.1 修改 `loadPlayer` 方法，SELECT 查询同时读取 `version` 列，设置到 Player 实例
- [x] 5.2 修改 `upsertPlayer` 方法，使用 `casUpsert` 替代 `INSERT ... ON CONFLICT DO UPDATE`，传入 `player.version`
- [x] 5.3 修改 `setPlayerOffline` 方法，使用 `casUpsert` 替代无条件写入
- [x] 5.4 在 `upsertPlayer` 和 `setPlayerOffline` 中处理 CAS 失败：记录 warn 日志包含 logicId 和冲突信息

## 6. 测试

- [x] 6.1 为 `casUpdate` 编写单元测试：成功更新、版本冲突、目标不存在三个场景
- [x] 6.2 为 `casUpsert` 编写单元测试：记录存在且匹配、记录不存在、版本冲突三个场景
- [x] 6.3 验证 Player 的 version 字段不影响 protobuf 序列化/反序列化
