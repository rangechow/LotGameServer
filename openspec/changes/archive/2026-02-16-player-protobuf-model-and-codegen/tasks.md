## 1. Protobuf 定义与代码生成

- [x] 1.1 创建 `proto/buf.yaml` 和 `proto/buf.gen.yaml` 配置文件
- [x] 1.2 创建 `proto/models/player.proto`：定义 `PlayerData` message（logic_id, gateway_node_id）
- [x] 1.3 运行 `npm run proto:gen` 生成 `packages/database/src/proto/generated/models/player_pb.ts`
- [x] 1.4 在 `package.json` 中添加 `proto:gen` 脚本

## 2. DB Schema 改造

- [x] 2.1 修改 `packages/database/src/schema/players.ts`：改为 KV 模式（id bigint PK + data bytea）
- [x] 2.2 生成 migration `0001_player-kv-schema.sql`
- [x] 2.3 执行 migration 应用新表结构

## 3. Player 模型改造

- [x] 3.1 改造 `services/lobby/src/models/player.ts`：从 interface 改为 Class 包装 protobuf 数据
- [x] 3.2 实现 `Player.create()` 工厂方法（使用 `MessageInitShape` 类型）
- [x] 3.3 实现 `Player.fromBytes()` 反序列化方法
- [x] 3.4 实现 `Player.toBytes()` 序列化方法
- [x] 3.5 添加便捷 getter（logicId, gatewayNodeId）
- [x] 3.6 添加业务方法示例（isOnGateway）

## 4. ClientManager 适配

- [x] 4.1 修改 `addClient` 使用 `Player.create()`
- [x] 4.2 修改 `upsertPlayer` 使用 `player.toBytes()`
- [x] 4.3 确保 `player.gatewayNodeId` 等外部访问兼容

## 5. Model 代码生成脚本

- [x] 5.1 创建 `scripts/gen-model.ts`：proto 解析 + 代码生成
- [x] 5.2 支持 snake_case → camelCase 字段名转换
- [x] 5.3 支持 proto 类型 → TypeScript 类型映射
- [x] 5.4 自动计算相对导入路径
- [x] 5.5 在 `package.json` 中添加 `gen:model` 脚本

## 6. 清理与文档

- [x] 6.1 删除多余的 `drizzle/.gitkeep` 文件
- [x] 6.2 移除 `player.ts` 中未使用的 `DescMessage` 导入
- [x] 6.3 在 `README.md` 中添加数据库、protobuf 模型、gen:model 使用文档
