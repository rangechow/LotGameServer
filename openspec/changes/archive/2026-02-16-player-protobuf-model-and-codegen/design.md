## 架构设计

### 数据存储模式

采用 KV 模式存储：

```
players 表
├── id: bigint (PK) — 玩家 logicId
└── data: bytea    — protobuf 序列化的完整玩家数据
```

优势：新增字段只需改 `.proto`，无需 DB migration。

### Player Class 设计

```
Player (Class)
├── data: PlayerData (protobuf)     ← 持久化数据
│   ├── logicId: bigint
│   └── gatewayNodeId: number
├── get logicId()                   ← 便捷 getter
├── get gatewayNodeId()
├── static create(init) → Player   ← 工厂方法
├── static fromBytes(buf) → Player ← 反序列化
├── toBytes() → Buffer             ← 序列化
└── [临时字段区域]                  ← 不持久化的运行时状态
```

### Protobuf 工具链

```
proto/models/*.proto
    ↓ npm run proto:gen (buf + protoc-gen-es)
packages/database/src/proto/generated/models/*_pb.ts
    ↓ npm run gen:model (scripts/gen-model.ts)
services/<svc>/src/models/<name>.ts (Model Class)
```

### gen-model.ts 生成规则

- 解析 `.proto` 文件的 message 定义
- 类名 = message 名去掉 `Data` 后缀（`PlayerData` → `Player`）
- 自动生成各字段的 getter
- 自动生成 `create()` / `fromBytes()` / `toBytes()` 方法
- 使用 `MessageInitShape` 类型确保类型安全
- 自动计算正确的相对导入路径

### 文件结构

```
proto/
├── buf.yaml                          # buf 模块配置
├── buf.gen.yaml                      # protobuf-es 代码生成配置
└── models/
    └── player.proto                  # PlayerData message 定义

packages/database/src/
├── proto/generated/models/
│   └── player_pb.ts                  # 自动生成的 TS 类型
└── schema/
    └── players.ts                    # Drizzle 表定义（KV 模式）

scripts/
└── gen-model.ts                      # Model 类代码生成器

services/lobby/src/
├── models/
│   └── player.ts                     # Player Class（包装 protobuf）
└── systems/
    └── client-manager.ts             # 使用 Player.create() / toBytes()
```
