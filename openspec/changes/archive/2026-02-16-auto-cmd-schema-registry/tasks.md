## 1. cmd-schema-registry 自动注册表

- [x] 1.1 新增 `packages/protocol/src/cmd-schema-registry.ts`
  - 实现 `cmdKeyToMessageName()` 命名转换函数
  - 实现两步自动注册（game-shared 客户端消息 + 本地内部消息）
  - 导出 `getSchemaByCmd()`、`hasCmdSchema()`

## 2. Handler 便捷 API

- [x] 2.1 修改 `packages/protocol/src/handler.ts`：HandlerContext 新增 `replyProto` 和 `pushProto` 方法
- [x] 2.2 修改 `packages/protocol/src/requester.ts`：MessageRequester 新增 `requestProto` 方法

## 3. 导出和集成

- [x] 3.1 修改 `packages/protocol/src/index.ts`：导出 `getSchemaByCmd`、`hasCmdSchema`、`cmdKeyToMessageName`
- [x] 3.2 改造 `services/lobby/src/handlers/multiply.handler.ts` 使用新 API

## 4. 文档

- [x] 4.1 新增 `docs/protocol-workflow.md`：完整的协议工作流文档

## 5. 验证

- [x] 5.1 `pnpm build` 编译通过
