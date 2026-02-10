## Context

当前 Gateway 和 Lobby 的 TCP 网络管道代码（socket 创建、FrameDecoder 接线、Dispatcher 构造、重连逻辑）直接内联在各自的 `index.ts` 中。两个服务约有 40-50 行几乎相同的网络管道代码。随着后续服务增多，这些样板代码会不断重复。

项目已有 `packages/protocol/`（帧编解码 + 消息分发框架），本次设计的网络模块在其上层封装，提供"插上即用"的 TCP 网络能力。定时器模块则补全时间驱动事件这一基础能力缺口。

## Goals / Non-Goals

**Goals:**
- 将 TCP Server / TCP Client 封装为可复用的类，服务通过创建实例 + 注册 handler 即获得网络能力
- 自动完成 FrameDecoder → Dispatcher 的接线，服务无需手动处理
- TcpClient 内置指数退避重连，可配置参数
- TcpServer 管理多个 peer 连接，提供连接/断开事件回调
- 提供 TimerManager，统一管理 delay 和 interval 定时器
- 定时器支持 ID 分配、cancel、clear 全部，防止泄漏
- 重写 Gateway 和 Lobby 验证模块可用性

**Non-Goals:**
- 不做 UDP 网络封装（当前仅 LogSvr 使用 UDP，且是单向发送）
- 不做跨进程的定时器持久化或分布式定时器
- 不做 WebSocket 封装（Gateway 的 WS 逻辑与业务高度绑定，不适合通用抽象）
- 不修改 `packages/protocol/` 的任何接口

## Decisions

### 1. 网络模块的 API 设计

**TcpServer** — 被动监听，接受多个连接：

```typescript
interface TcpServerOptions {
  port: number;
  host?: string;
  logger: Logger;
}

class TcpServer {
  constructor(options: TcpServerOptions);
  // 注册消息 handler，内部创建 Dispatcher
  register(msgType: number, handle: MessageHandler['handle']): void;
  // 获取 sendFrame 函数，用于主动发帧到指定 peer
  // 对外只暴露 sendFrame，不暴露 raw socket
  sendFrame(peerId: string, header: Header, payload: Buffer): void;
  // 连接生命周期事件
  onConnect(cb: (peerId: string) => void): void;
  onDisconnect(cb: (peerId: string) => void): void;
  // 启动监听
  start(): void;
  stop(): void;
}
```

**TcpClient** — 主动连接，单个 peer，自动重连：

```typescript
interface TcpClientOptions {
  host: string;
  port: number;
  logger: Logger;
  reconnect?: {
    initialDelay?: number;   // default 1000
    maxDelay?: number;       // default 30000
  };
}

class TcpClient {
  constructor(options: TcpClientOptions);
  register(msgType: number, handle: MessageHandler['handle']): void;
  sendFrame(header: Header, payload: Buffer): void;
  onConnect(cb: () => void): void;
  onDisconnect(cb: () => void): void;
  connect(): void;
  disconnect(): void;
}
```

**Rationale:** TcpServer 需要 peerId 区分多个连接（当前 Lobby 只有一个 Gateway 连接，但设计上应支持多个）。TcpClient 只有一个对端，无需 peerId。两者都内部创建 `MessageDispatcher` 和 `FrameDecoder`，服务端代码只需 `register` + 事件回调。

**Alternative considered:** 用单一 `TcpPeer` 类同时支持 server/client → 否决，两种角色的生命周期和重连语义完全不同，合并会增加条件分支。

### 2. TcpServer 的 peerId 方案

使用 `${remoteAddress}:${remotePort}` 作为 peerId。简单且在单进程内唯一。

**Alternative considered:** 自增数字 ID → 可行但字符串形式在日志中更直观。

### 3. TcpServer 的 Dispatcher 策略

TcpServer 为**所有 peer 共享一个 Dispatcher**（handler 注册一次即可）。每个 peer 各自拥有一个 `FrameDecoder`。Dispatcher 的 `sendFrame` 函数根据当前上下文自动绑定到发送方 peer 的 socket。

**Rationale:** handler 逻辑对所有 peer 一致，无需按 peer 区分 handler。HandlerContext 的 `reply()` 和 `push()` 已经携带 logicId 信息，不需要知道具体 peer。

### 4. 定时器模块 API 设计

```typescript
type TimerId = number;
type TimerCallback = () => void;

class TimerManager {
  // 一次性延迟
  addDelay(delayMs: number, callback: TimerCallback): TimerId;
  // 周期性重复
  addInterval(intervalMs: number, callback: TimerCallback): TimerId;
  // 取消单个定时器
  cancel(id: TimerId): boolean;
  // 清理所有定时器
  clear(): void;
  // 当前活跃定时器数量
  get size(): number;
}
```

**Rationale:** 封装 `setTimeout` / `setInterval`，核心价值在于统一 ID 管理和 `clear()` 全量清理。服务关闭时调 `clear()` 防止泄漏。使用自增数字 ID 而非 Node.js 的 `Timeout` 对象，对外更简洁。

**Alternative considered:** EventEmitter 风格（`timer.on('tick', cb)`）→ 否决，定时器是独立的，不适合共享事件名。

### 5. 模块目录结构

```
packages/network/
  src/
    tcp-server.ts    # TcpServer 类
    tcp-client.ts    # TcpClient 类
    index.ts         # 导出
packages/timer/
  src/
    timer-manager.ts # TimerManager 类
    index.ts         # 导出
```

### 6. 依赖关系

```
packages/network/ → packages/protocol/ (FrameDecoder, MessageDispatcher, encodeFrame)
                  → packages/logger/   (Logger type)
packages/timer/   → (无外部依赖)
services/gateway/ → packages/network/  (TcpClient)
services/lobby/   → packages/network/  (TcpServer)
```

Timer 模块无依赖，network 模块依赖 protocol 和 logger。

## Risks / Trade-offs

- **[Risk] TcpServer 多 peer 场景下 sendFrame 路由** → Mitigation: 通过 HandlerContext 的 reply/push 自动路由到正确的 socket，TcpServer 内部维护 peerId → socket 映射。
- **[Risk] Dispatcher 共享导致的并发问题** → Mitigation: Node.js 单线程模型，dispatch 本身是 async 但顺序执行，无竞态。
- **[Trade-off] Timer 模块功能简洁 vs 功能丰富** → 当前仅支持 delay/interval，不支持 cron 表达式或优先级队列。保持简单，后续按需扩展。
- **[Trade-off] TcpServer peerId 用字符串** → 日志友好但 Map 查找略慢于数字 key，在当前规模可忽略。
