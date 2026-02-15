## Context

game-shared 已完成 uint32 结构化命令字体系和 Proto JSON 自动生成的实现。easy_server 通过 `@rangechow/game-protocol` 依赖引入 WsMsgCmd，需要适配新的命令字值和键名。

## Goals / Non-Goals

**Goals:**
- 消除客户端-服务端命令字的重复定义，从 game-shared 单一来源导入
- 消除手写 `getMessageNameFromMsgType` 映射表
- 适配新的 WsMsgCmd 键名（`TEXT_REQ` 等）

**Non-Goals:**
- 不改变系统消息（CLIENT_CONNECTED 等）的值和键名
- 不改变 TCP 帧头格式
- 不改变服务注册流程

## Decisions

### D1: MsgType 合并策略

```typescript
export const SystemMsgType = { CLIENT_CONNECTED: 0x00000001, ... } as const;
import { WsMsgCmd } from '@rangechow/game-protocol';
export const MsgType = { ...SystemMsgType, ...WsMsgCmd } as const;
```

**Rationale**: handler 代码继续使用 `MsgType.XXX` 统一访问，无需关心消息来源。SystemMsgType 单独导出供仅需系统消息的场景使用。

### D2: 消息名映射来源

```typescript
// 系统消息: 本地 systemMsgTypeToName
// 客户端消息: game-shared 的 msgCmdToMessageName
```

**Rationale**: 系统消息（ClientConnected 等）是服务端独有概念，不在 game-shared 的 proto 中定义，必须本地维护。客户端消息映射从 game-shared 导入，与 proto 定义保持同步。

## Risks / Trade-offs

- **[键名变化]** → lobby handler 中批量重命名，一次性完成
- **[依赖 game-shared 编译产物]** → 需要先 build game-protocol 再 build easy_server
