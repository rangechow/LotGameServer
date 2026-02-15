## Why

Handler 中存在大量 protobuf 编解码样板代码：每次回复或请求都需要 `import Schema` → `create(Schema, data)` → `toBinary` → `Buffer.from` → `ctx.reply(cmd, buf)`。同时 cmd 到 Schema 的关联完全靠开发者手动 import 正确的 Schema，容易出错且维护成本高。

项目中已有完整的命名约定链（MsgType key → messageName → SchemaName），可以利用这一约定实现 cmd → Schema 的**自动注册**，从而提供无需传 Schema 的便捷 API。

## What Changes

- **新增** `cmd-schema-registry.ts`：统一的 cmd → Schema 自动注册表，利用命名约定（`MULTIPLY_REQ` → `MultiplyRequest` → `MultiplyRequestSchema`）在模块加载时自动建立映射，开发者无需手动维护
- **修改** `handler.ts`：HandlerContext 新增 `replyProto(msgType, message)` 和 `pushProto(logicId, msgType, message)` 方法，内部自动通过 cmd 查找 Schema 进行编码
- **修改** `requester.ts`：MessageRequester 新增 `requestProto(reqCmd, reqMessage, logicId, ...)` 方法，自动编码请求、自动解码响应（resp cmd = req cmd + 1 约定）
- **修改** `index.ts`：导出新增的 `getSchemaByCmd`、`hasCmdSchema`、`cmdKeyToMessageName` API
- **改造** `multiply.handler.ts`：作为示例，使用新 API 替代手动编解码
- **新增** `docs/protocol-workflow.md`：完整的协议工作流文档

## Capabilities

### New Capabilities
- `cmd-schema-registry`: cmd → Schema 自动注册表，提供 `getSchemaByCmd`、`hasCmdSchema`、`cmdKeyToMessageName` API

### Modified Capabilities
- `message-framework`: HandlerContext 新增 replyProto/pushProto，MessageRequester 新增 requestProto
- `lobby-service`: multiply.handler.ts 改用 replyProto/requestProto 替代手动编解码

## Impact

- **packages/protocol/src/cmd-schema-registry.ts**: 新增文件，126 行
- **packages/protocol/src/handler.ts**: 新增 replyProto/pushProto 方法
- **packages/protocol/src/requester.ts**: 新增 requestProto 方法
- **packages/protocol/src/index.ts**: 新增 cmd-schema-registry 导出
- **services/lobby/src/handlers/multiply.handler.ts**: 改用新 API
