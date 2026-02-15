## Context

Handler 中 protobuf 编解码的样板代码过多，每次新增消息都要手动 import Schema 并编写 `create → toBinary → Buffer.from` 流程。项目已有完整的 MsgType key 到 proto message name 的命名约定链，可以用来自动化 cmd → Schema 的注册。

## Goals / Non-Goals

**Goals:**
- 实现 cmd → Schema 的全自动注册，开发者新增消息时无需手动维护映射表
- 提供 `replyProto`、`pushProto`、`requestProto` 便捷 API，消除 handler 中的编解码样板代码
- 保持向后兼容，原有 `reply`、`push`、`request` API 不变

**Non-Goals:**
- 不修改 proto 文件定义或 scan-proto.ts 脚本
- 不修改 game-shared 的客户端侧代码
- 不追求编译期完整类型安全（运行时便利性优先）

## Decisions

### D1: 命名约定驱动的自动注册

```
MsgType key         →  messageName          →  Schema 变量名
MULTIPLY_REQ        →  MultiplyRequest      →  MultiplyRequestSchema
GET_RANDOM_VALUE_RESP → GetRandomValueResponse → GetRandomValueResponseSchema
```

转换规则：
- `_REQ` → `Request`, `_RESP` → `Response`, `_NOTIFICATION` → `Notification`, `_EVENT` → `Event`
- `UPPER_SNAKE` → `PascalCase`
- Schema 变量 = `{messageName}Schema`

**Rationale**: 项目已有的命名约定是确定性的（scan-proto.ts 中 `messageNameToWsKey` 的反函数），无需引入额外的映射配置。

### D2: 两步注册策略

1. **客户端-服务端消息**: 利用 game-shared 已有的 `msgCmdToMessageName` + `msgSchemaMap` 批量注册
2. **服务端内部消息**: 遍历 MsgType 所有 key，通过 `cmdKeyToMessageName` + 本地 Schema 模块自动匹配

没有 Schema 的控制消息（HEARTBEAT、CLIENT_CONNECTED 等）自动跳过。

**Rationale**: 复用 game-shared 的映射数据避免重复，本地 Schema 通过 `import *` 收集后按名称查找。

### D3: resp cmd = req cmd + 1 约定

`requestProto` 自动以 `reqCmd + 1` 作为 resp cmd 查找 Schema 解码响应。

**Rationale**: 项目中所有 req/resp 对都遵循相邻编号约定（SystemMsgType 和 WsMsgCmd 皆如此），无需额外传入 respCmd。

### D4: 类型安全权衡

`replyProto` 接收 `Record<string, unknown>`，`requestProto` 返回 `any`。不传 Schema 意味着无法编译期推导类型。

**Rationale**: 用运行时便利性换取编译期类型安全。需要类型安全的场景可继续使用原有 API。

## Risks / Trade-offs

- **[命名不匹配]** → 如果 MsgType key 不遵循约定，Schema 不会注册，运行时抛错。通过 FAQ 文档和明确的命名规范规避
- **[运行时类型退化]** → `replyProto`/`requestProto` 返回 `any`。可接受的权衡，减少了大量样板代码
