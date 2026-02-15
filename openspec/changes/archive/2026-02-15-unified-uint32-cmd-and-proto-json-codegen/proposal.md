## Why

客户端-服务端共享命令字在 `easy_server/MsgType` 和 `game-shared/WsMsgCmd` 中各有一份定义，需手动同步。同时 `message.ts` 中的 `getMessageNameFromMsgType` 手写了一份硬编码映射表，新增消息时容易遗漏更新。

game-shared 已统一使用结构化 uint32 命令字体系 (`0xSSTPNNNN`)，easy_server 需要适配。

## What Changes

- **BREAKING** `MsgType` 拆分为 `SystemMsgType`（服务端专有的系统消息）+ 从 game-shared 导入的 `WsMsgCmd`（客户端-服务端共享消息）
- **BREAKING** 客户端业务消息键名变更：`TEXT_REQUEST`→`TEXT_REQ`，`TEXT_RESPONSE`→`TEXT_RESP`，`CLICK_COORDINATE_REQUEST`→`CLICK_COORDINATE_REQ` 等
- `message.ts` 中的 `getMessageNameFromMsgType` 改为使用 game-shared 的 `msgCmdToMessageName` 映射表 + 本地 `systemMsgTypeToName`
- 导出新增 `SystemMsgType`

## Capabilities

### Modified Capabilities
- `binary-protocol`: MsgType 拆分为 SystemMsgType + WsMsgCmd，值从 uint16 变为 uint32
- `lobby-service`: handler 注册和消息处理使用新的 WsMsgCmd 键名
- `gateway-service`: 无需修改（仅引用系统消息键名）

## Impact

- **packages/protocol/src/types.ts**: 新增 SystemMsgType，MsgType 改为展开合并
- **packages/protocol/src/message.ts**: 使用 game-shared msgCmdToMessageName，移除手写映射
- **packages/protocol/src/index.ts**: 新增 SystemMsgType 导出
- **services/lobby/src/index.ts**: 所有业务消息 handler 键名更新
- **services/gateway/src/index.ts**: 无变更
