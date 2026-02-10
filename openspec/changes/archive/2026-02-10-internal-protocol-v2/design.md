## Context

当前 Gateway ↔ Lobby 间使用 4 字节长度 + JSON 文本帧协议，`ServiceMessage { connId, type, data }` 结构简单但缺乏类型安全、消息关联、错误处理等能力。Lobby 的消息分发是硬编码 switch，不可扩展。

## Goals / Non-Goals

**Goals:**
- 设计 38 字节固定 header 的二进制帧协议，payload 使用 protobuf 序列化
- 实现消息事件框架：handler 注册/自动分发、request-response Promise 关联、插件化 handler
- 协议级 trace 传播（traceId/spanId 在 header 中）
- logicId(uint64) 替代 UUID 字符串，紧凑高效
- Gateway 和 Lobby 适配新协议

**Non-Goals:**
- 不做协议加密（flags 预留位）
- 不做协议压缩（flags 预留位）
- 不做客户端 WebSocket 协议变更（Gateway 对外仍是 text WebSocket）
- 不做服务发现变更

## Decisions

### 1. Header 格式（38 字节固定长度）

```
Offset  Field      Size  Type      Description
─────────────────────────────────────────────────
0       magic      2     uint16BE  协议魔数 0xEB17
2       version    1     uint8     协议版本（当前 1）
3       flags      1     uint8     位域：bit0=压缩, 其余预留
4       msgType    2     uint16BE  消息类型编号
6       msgId      4     uint32BE  请求序列号（push/system 填 0）
10      bodyLen    4     uint32BE  payload 字节长度
14      logicId    8     uint64BE  客户端连接 ID
22      traceId    8     uint64BE  链路追踪 ID
30      spanId     8     uint64BE  跨度 ID
─────────────────────────────────────────────────
Total: 38 bytes
```

**选择理由**: 固定长度 header 解析简单高效，无需变长编码。38 字节开销在 TCP 长连接场景可忽略。

### 2. msgType 分段约定

| 范围 | 用途 |
|---|---|
| 0x0000 - 0x00FF | 系统消息（连接事件、心跳等） |
| 0x0100 - 0x0FFF | 框架消息（request/response 通用） |
| 0x1000 - 0xFFFF | 业务消息 |

预定义系统消息：
- `0x0001` — ClientConnected
- `0x0002` — ClientDisconnected
- `0x0010` — Heartbeat

### 3. Protobuf 方案：protobufjs

**选择**: `protobufjs` 运行时加载 `.proto` 文件
**理由**: 无需 protoc 编译步骤，开发迭代快。通过 `protobufjs/light` + 静态生成也可获得强类型支持。
**消息设计**: 每个 msgType 对应一个 protobuf message 定义。框架根据 msgType 选择对应的 proto message 进行 decode。

### 4. 消息事件框架设计

```
packages/protocol/
├── src/
│   ├── header.ts          # Header 编解码（38字节）
│   ├── frame.ts           # 帧编解码（header + payload）
│   ├── types.ts           # 类型定义（Header, MsgType 等）
│   ├── dispatcher.ts      # 消息分发器（handler 注册 + 自动分发）
│   ├── requester.ts       # request-response 关联（Promise 式）
│   ├── handler.ts         # Handler 基类/接口
│   └── index.ts           # 公共导出
└── proto/
    └── messages.proto     # protobuf 消息定义
```

**Dispatcher（分发器）**:
```typescript
class MessageDispatcher {
  register(msgType: number, handler: MessageHandler): void;
  dispatch(header: Header, payload: Buffer): Promise<void>;
}
```

**Requester（请求器）**:
```typescript
class MessageRequester {
  request(msgType: number, payload: Buffer, logicId: bigint, timeout?: number): Promise<{ header: Header, payload: Buffer }>;
  handleResponse(header: Header, payload: Buffer): void;
}
```
- 内部维护 `Map<msgId, { resolve, reject, timer }>` 等待响应
- 超时自动 reject
- msgId 自增分配

**Handler 接口**:
```typescript
interface MessageHandler {
  msgType: number;
  handle(header: Header, payload: Buffer, ctx: HandlerContext): Promise<void>;
}
```

**HandlerContext** 提供：
- `reply(msgType, payload)` — 回复当前请求（自动填充 msgId、logicId）
- `push(logicId, msgType, payload)` — 主动推送
- `logger` — 已绑定 traceId 的日志实例

### 5. logicId 分配

Gateway 维护 uint64 自增计数器。每个新 WebSocket 连接分配一个 logicId。比 UUID（36 字节文本 / 16 字节二进制）更紧凑，8 字节 bigint 足够用。

### 6. trace 传播

traceId 和 spanId 从 header 中提取后自动注入 HandlerContext。handler 内的日志调用自动携带这些信息，无需手动使用 AsyncLocalStorage（但仍可兼容）。

## Risks / Trade-offs

- **[Breaking change]** → 协议完全不兼容旧版 → 目前无生产部署，可直接替换
- **[protobufjs 包体]** → protobufjs 较大（~150KB） → 服务端场景可接受
- **[uint64/BigInt]** → Node.js BigInt 在某些 JSON 序列化场景不方便 → 仅在协议层使用，不进入 JSON
- **[复杂度增加]** → 从简单 JSON 到 header+protobuf+框架 → 换取可扩展性和类型安全
