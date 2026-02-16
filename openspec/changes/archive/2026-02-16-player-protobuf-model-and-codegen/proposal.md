## Why

Player 模型之前以平铺字段方式存入数据库，每次添加新字段都需要修改表结构、生成 migration。同时 serialize/deserialize 逻辑需要手动同步每个字段，维护成本高。

改造为 protobuf 序列化 + KV 存储模式后：
- 新增字段只需改 `.proto` 文件，DB 表结构无需变更
- 使用 Class 包装 protobuf 数据，可区分持久化数据和临时运行时状态
- 提供 `gen:model` 代码生成脚本，新增 proto 模型时自动生成 Model 类模板

## What Changes

- 创建 `proto/models/player.proto`：Player 的 protobuf 定义
- 新增 `proto/buf.yaml`、`proto/buf.gen.yaml`：protobuf 代码生成配置
- 改造 DB `players` 表为 KV 模式：`id(bigint PK)` + `data(bytea)`
- 改造 `Player` 从 interface 为 Class，包装 protobuf 数据对象
- 新增 `scripts/gen-model.ts`：根据 proto message 自动生成 Model 类

## Capabilities

### New Capabilities

- `proto-model-codegen`: protobuf 模型定义和 Model 类代码生成工具链

### Modified Capabilities

- `lobby-service`: Player 模型改为 Class，内部使用 protobuf 序列化存储
- `database-package`: players 表改为 KV 模式（id + bytea）

## Impact

- **新增文件**: `proto/` 目录、`scripts/gen-model.ts`、`packages/database/src/proto/generated/`
- **修改文件**: `player.ts`（interface → class）、`client-manager.ts`（适配新 API）、`players.ts`（KV schema）、`package.json`（新增 scripts）、`README.md`（添加使用文档）
- **DB migration**: 0001 — DROP 旧 players 表，CREATE 新 KV 表
