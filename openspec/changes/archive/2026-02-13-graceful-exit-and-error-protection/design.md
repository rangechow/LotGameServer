## Context

当前三个服务（Gateway、Lobby、LogSvr）均为独立 Node.js 进程，通过 shell 脚本启动和停止。各服务入口为顶层脚本（非 class 封装），启动后立即进入事件循环。停止时 `stop-local.sh` 直接 `kill $pid` 发送 SIGTERM，进程无任何信号处理直接终止。

现有模块已提供清理方法但从未被调用：
- `TcpServer.stop()` — 断开所有 peer 并关闭 server
- `TcpClient.disconnect()` — 设置 `stopped=true` 阻止重连并销毁 socket
- `Logger.close()` — 关闭 UDP socket
- `TimerManager.clear()` — 清除所有定时器

服务间依赖关系：Gateway → Lobby（TCP），所有服务 → LogSvr（UDP 日志）。

## Goals / Non-Goals

**Goals:**
- 所有服务在收到 SIGTERM/SIGINT 时执行优雅退出，按序清理资源后退出
- 全局捕获 `uncaughtException` 和 `unhandledRejection`，记录错误日志后退出
- 提供超时保护，确保进程不会因清理挂起而永不退出
- 退出过程中不再接受新连接，已有连接正常关闭
- 新增 `packages/lifecycle` 模块，各服务通过简单调用集成

**Non-Goals:**
- 不实现跨服务的协调退出（如先退 Gateway 再退 Lobby）——由部署脚本/编排层负责
- 不实现热重启或零停机重载
- 不实现健康检查端点（可作为后续独立 change）
- 不修改 `TcpServer`/`TcpClient`/`Logger`/`TimerManager` 的内部实现——只在服务层调用已有清理方法

## Decisions

### D1: 新建 `packages/lifecycle` 模块而非内联到各服务

**决定**: 创建 `packages/lifecycle` 包提供 `Lifecycle` 类。

**理由**: 三个服务（以及未来新增的服务）都需要相同的信号处理和异常保护逻辑。抽取为独立模块避免重复代码，且与已有的 `packages/*` 结构一致。

**替代方案**: 在每个服务入口内联信号处理代码——会导致三份几乎相同的代码，违反项目 monorepo 的模块化模式。

### D2: 基于回调注册的退出钩子，而非事件发射器

**决定**: `Lifecycle` 提供 `onShutdown(name, fn)` 方法注册退出钩子，退出时按注册逆序执行。

```typescript
const lifecycle = new Lifecycle({ logger, timeoutMs: 5000 });
lifecycle.onShutdown('tcp-server', () => server.stop());
lifecycle.onShutdown('logger', () => logger.close());
lifecycle.install(); // 注册信号和异常处理
```

**理由**:
- 逆序执行自然符合依赖关系——先注册基础设施（logger），后注册业务层（tcp-server），退出时先关业务再关基础设施
- 回调模式比 EventEmitter 更简单直观，且天然支持 async 函数
- 与已有的 `TcpServer.stop()`、`Logger.close()` 等方法签名匹配

**替代方案**: 使用 EventEmitter 的 `shutdown` 事件——增加复杂度但不增加价值，且 EventEmitter 没有内建的顺序执行语义。

### D3: 固定超时 + `process.exit()` 强制退出

**决定**: 退出流程开始时启动超时计时器（默认 5 秒），超时后调用 `process.exit(1)` 强制终止。

**理由**: 清理操作可能因网络 hang 住而永不完成。游戏服务对退出速度有要求（部署/扩缩容场景），5 秒足够完成正常的连接关闭和日志刷新。

**替代方案**: 不设超时，依赖 `unref()` 让事件循环自然退出——风险是某些资源（如 TCP socket）可能保持事件循环活跃导致进程挂起。

### D4: `uncaughtException`/`unhandledRejection` 处理策略

**决定**: 捕获异常后记录错误日志，然后触发同样的优雅退出流程（同 SIGTERM），以退出码 1 退出。

**理由**:
- Node.js 官方建议 `uncaughtException` 后不应继续运行，进程状态可能已损坏
- 但直接崩溃会丢失日志和连接，走优雅退出流程可以关闭连接、刷新日志
- 使用退出码 1 区分正常退出（0）和异常退出

**替代方案**: 只记录日志不退出——违反 Node.js 最佳实践，进程状态可能已不一致。

### D5: 退出时的 WebSocket 关闭行为

**决定**: Gateway 退出时对所有 WebSocket 连接调用 `ws.close(1001, 'server shutting down')`，使用标准的 1001（Going Away）状态码。

**理由**: 客户端可以根据 1001 状态码区分服务主动关闭和异常断开，决定是否重连。直接 `destroy()` 不会发送 close frame，客户端会以为是网络故障。

### D6: 重复信号保护

**决定**: 第一次收到 SIGTERM/SIGINT 触发优雅退出，退出过程中再次收到信号则立即 `process.exit(1)`。

**理由**: 运维人员可能在等不及时连续发送信号。第二次信号表示"不想等了，立即退"的意图。

## Risks / Trade-offs

- **[日志丢失风险]** LogSvr 使用 UDP 接收日志，退出时其他服务的最后几条日志可能因 LogSvr 先退出而丢失 → 由部署脚本控制退出顺序缓解（先退 Gateway/Lobby，最后退 LogSvr）；本模块不解决跨进程协调
- **[超时误杀]** 5 秒超时可能对大量连接的场景不够 → 超时时间通过构造参数可配，服务可根据需要调整
- **[退出时 async 钩子抛异常]** 某个钩子抛异常可能阻断后续钩子执行 → 每个钩子独立 try-catch，失败记录日志后继续执行下一个
