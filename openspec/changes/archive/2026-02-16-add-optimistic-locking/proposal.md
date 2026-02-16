## Why

当前 `players` 表使用 KV 模式（`id` + protobuf `data`），所有写操作通过 `INSERT ... ON CONFLICT DO UPDATE` 直接覆盖，没有任何并发控制。在多进程/多实例部署环境下，两个 Lobby 实例可能同时读取同一玩家数据、各自修改后写回，导致 lost update（后写覆盖先写，丢失中间修改）。随着服务水平扩展和业务复杂度增加，这个问题需要在数据层面根治。

## What Changes

- 将 `version` 整数列作为建表标准规范，所有表（现有及未来新建）都必须包含 `version` 列
- 提供带 `version` 列的建表基础设施（schema helper / base columns），后续新建表自动包含
- 为现有 `players` 表通过迁移添加 `version` 列
- **BREAKING**: 数据库写操作从无条件 upsert 改为 version-based CAS（Compare-And-Swap），更新时必须携带当前 version，version 不匹配则更新失败
- 在 `packages/database` 中提供通用的乐观锁 update helper，支持自动重试
- `ClientManager` 的 `upsertPlayer` 和 `setPlayerOffline` 改用乐观锁写入

## Capabilities

### New Capabilities
- `optimistic-locking`: 基于 version 字段的乐观锁机制，包括建表标准规范（所有表必须含 version 列）、schema base columns helper、CAS update helper、冲突重试策略

### Modified Capabilities
- `lobby-service`: ClientManager 的数据持久化操作需要使用乐观锁，Player 模型需要携带 version 信息

## Impact

- **packages/database**: schema 变更（所有表标准包含 version 列）、提供建表 base columns helper、新增迁移文件、新增乐观锁 helper 模块
- **services/lobby**: ClientManager 写操作改用 CAS、Player 模型需感知 version
- **数据库**: 需要执行迁移为现有 players 表记录添加 `version` 列（默认值 1）
- **建表规范**: 后续所有新表定义必须使用包含 version 列的 base columns
