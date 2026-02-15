## 1. 协议层重构

- [x] 1.1 修改 `packages/protocol/src/types.ts`：拆分 MsgType 为 SystemMsgType + import WsMsgCmd 合并
- [x] 1.2 修改 `packages/protocol/src/message.ts`：getMessageNameFromMsgType 使用 game-shared msgCmdToMessageName + 本地 systemMsgTypeToName
- [x] 1.3 修改 `packages/protocol/src/index.ts`：导出 SystemMsgType

## 2. 服务 Handler 更新

- [x] 2.1 修改 `services/lobby/src/index.ts`：HANDLED_CMDS 和 handler 注册从 TEXT_REQUEST→TEXT_REQ 等键名更新
- [x] 2.2 检查 `services/gateway/src/index.ts`：确认仅引用系统消息键名（无需修改）

## 3. 验证

- [x] 3.1 `pnpm build` 编译通过
- [x] 3.2 `pnpm test` 全部 141 个测试通过
