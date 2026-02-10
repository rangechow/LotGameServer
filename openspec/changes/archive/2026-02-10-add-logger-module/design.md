## Context

当前 easy-server 各服务（Gateway、Lobby）使用 `console.log/warn/error` 输出日志，缺少：
- 统一日志格式
- 日志级别过滤
- 请求链路追踪（traceId/spanId）
- 持久化到文件
- 集中收集和管理

项目采用 TypeScript + Node.js 单仓架构，服务间通过 TCP 通讯，配置使用 JSON 文件按环境加载。

## Goals / Non-Goals

**Goals:**
- 提供统一的 Logger 客户端库（`packages/logger/`），各服务通过简单 API 输出结构化日志
- 使用 UDP 将日志发送到本机 logsvr，无需外部依赖
- 两层日志级别过滤：服务端预过滤减少 UDP 流量，logsvr 最终过滤确保输出一致性
- 使用 AsyncLocalStorage 自动传播 traceId/spanId，业务代码无需手动传递
- logsvr 按日期自动轮转日志文件
- 纯 Node.js 内置模块实现（`dgram`、`fs`、`async_hooks`），零外部依赖

**Non-Goals:**
- 不支持远程 logsvr（仅本机 UDP）
- 不实现日志查询/检索功能
- 不做日志压缩/归档
- 不支持结构化 JSON 日志格式（使用管道符分隔的文本格式）
- 不实现 log4j 式的复杂 appender/layout 系统

## Decisions

### 1. 传输协议：UDP

**选择**: UDP (`dgram` 模块)
**理由**: 日志是非关键路径操作，UDP 不会因 logsvr 故障阻塞业务服务。发送失败可静默丢弃。
**备选**: TCP —— 可靠但会引入连接管理复杂性，且 logsvr 故障时可能反压业务服务。

### 2. 日志格式：管道符分隔文本

**选择**: `时间|级别|进程名|PID|文件:行号|traceId|spanId|消息内容`
**理由**: 紧凑、易解析、人类可读。消息内容放最后允许内容中包含 `|`。
**备选**: JSON 格式 —— 机器友好但可读性较差，且序列化开销更大。

### 3. Trace 传播：AsyncLocalStorage

**选择**: 使用 `node:async_hooks` 的 `AsyncLocalStorage` 自动传播 traceId/spanId
**理由**: 业务代码无感知，只需在入口点（如 Gateway 收到请求时）设置一次，后续所有异步调用链中的日志自动携带。
**备选**: 手动参数传递 —— 侵入性强，容易遗漏。

### 4. 两层过滤架构

**选择**: 服务端 Logger 和 logsvr 各自维护独立日志级别配置
**理由**: 服务端预过滤减少不必要的 UDP 流量和序列化开销。logsvr 作为最终网关确保输出一致性（级别只可能更严格）。
**过滤规则**: 级别排序 debug < info < warn < error，设置某级别时只输出该级别及以上。

### 5. 日志文件轮转：按日期

**选择**: logsvr 按日期（YYYY-MM-DD）切割日志文件，文件名格式 `app-YYYY-MM-DD.log`
**理由**: 简单可靠，每天一个文件易于管理和清理。

### 6. 调用位置获取：Error.stack 解析

**选择**: 通过 `new Error().stack` 获取调用者的文件名和行号
**理由**: Node.js 原生支持，无需额外依赖。虽有性能开销，但日志操作可接受。
**优化**: 仅在满足级别过滤后才获取调用栈。

## Risks / Trade-offs

- **[UDP 丢包]** → 本机 UDP 丢包概率极低；日志系统本身可接受少量丢失，不影响业务
- **[Error.stack 性能]** → 每次日志调用创建 Error 对象获取调用栈有性能开销 → 预过滤可大幅减少实际获取次数；debug 级别在生产环境通常被过滤
- **[logsvr 单点故障]** → logsvr 崩溃时日志丢失 → 服务本身不受影响（UDP fire-and-forget）；可通过进程管理器自动重启
- **[AsyncLocalStorage 开销]** → 微小的内存和 CPU 开销 → 对游戏服务器场景可接受
