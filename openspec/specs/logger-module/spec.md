### Requirement: Logger 提供分级日志 API
Logger 模块 MUST 提供 `debug`、`info`、`warn`、`error` 四个日志方法，接受消息字符串参数。

#### Scenario: 调用各级别日志方法
- **WHEN** 业务代码调用 `logger.info("message")`
- **THEN** SHALL 按日志格式组装日志条目并通过 UDP 发送到 logsvr

#### Scenario: 级别排序
- **WHEN** 配置日志级别为 `warn`
- **THEN** SHALL 仅输出 `warn` 和 `error` 级别日志，`debug` 和 `info` 被过滤

### Requirement: Logger 服务端预过滤
Logger MUST 在发送前根据配置的日志级别进行预过滤，低于配置级别的日志不发送。

#### Scenario: 预过滤生效
- **WHEN** Logger 配置级别为 `info`，业务代码调用 `logger.debug("msg")`
- **THEN** SHALL 不发送该日志（debug < info）

#### Scenario: 预过滤通过
- **WHEN** Logger 配置级别为 `info`，业务代码调用 `logger.warn("msg")`
- **THEN** SHALL 发送该日志到 logsvr

### Requirement: Logger 日志格式
Logger MUST 将日志格式化为管道符分隔的文本：`时间|级别|进程名|PID|文件:行号|traceId|spanId|消息内容`。

#### Scenario: 完整日志格式
- **WHEN** 在 traceId=abc123、spanId=span1 的上下文中调用 `logger.info("player joined")`
- **THEN** SHALL 生成格式如 `2025-01-01T12:00:00.000Z|INFO|lobby|12345|handler.ts:42|abc123|span1|player joined`

#### Scenario: 无 trace 上下文
- **WHEN** 无 AsyncLocalStorage 上下文时调用 `logger.info("startup")`
- **THEN** SHALL 使用 `-` 填充 traceId 和 spanId，如 `...|-|-|startup`

### Requirement: Logger 使用 UDP 发送日志
Logger MUST 通过 UDP 将格式化的日志发送到配置指定的 logsvr 地址。

#### Scenario: UDP 发送
- **WHEN** 日志通过预过滤
- **THEN** SHALL 通过 UDP 将完整日志行发送到配置的 logsvr 地址和端口

#### Scenario: logsvr 不可用
- **WHEN** logsvr 未启动或 UDP 发送失败
- **THEN** SHALL 静默忽略错误，不影响业务服务运行

### Requirement: Logger 自动传播 trace 上下文
Logger MUST 使用 AsyncLocalStorage 自动传播 traceId 和 spanId。

#### Scenario: 在 trace 上下文中记录日志
- **WHEN** 在 `runWithTrace(traceId, spanId, fn)` 内调用 logger
- **THEN** SHALL 自动在日志中包含对应的 traceId 和 spanId

#### Scenario: 嵌套异步调用
- **WHEN** 在 trace 上下文中发起异步操作，异步回调中调用 logger
- **THEN** SHALL 仍然能获取到正确的 traceId 和 spanId

### Requirement: Logger 获取调用位置
Logger MUST 在日志中包含调用者的文件名和行号。

#### Scenario: 获取调用位置
- **WHEN** 在 `services/lobby/src/handler.ts` 第 42 行调用 `logger.info("msg")`
- **THEN** SHALL 在日志中记录 `handler.ts:42`

### Requirement: Logger 创建实例
Logger MUST 提供 `initLogger` 初始化函数和 `createLogger` 工厂函数。`initLogger` 接受 logsvr 的 UDP 端口配置，`createLogger` 接受进程名和日志级别，返回绑定的 Logger 实例。

#### Scenario: 初始化 Logger 模块
- **WHEN** 服务启动时调用 `initLogger({ udpPort })`
- **THEN** SHALL 缓存 logsvr 的 UDP 端口配置，供后续 createLogger 使用

#### Scenario: 创建命名 Logger
- **WHEN** 调用 `createLogger("lobby", "debug")`
- **THEN** SHALL 返回一个进程名为 `lobby`、日志级别为 `debug` 的 Logger 实例，使用已缓存的 UDP 端口

### Requirement: Logger 导出统一日志级别常量
Logger 模块 MUST 导出 `LOG_LEVELS` 常量和 `LogLevel` 类型，供 Logger 和 LogSvr 共用。

#### Scenario: 导入日志级别常量
- **WHEN** LogSvr 需要进行日志级别比较
- **THEN** SHALL 从 `packages/logger/src` 导入 `LOG_LEVELS` 和 `LogLevel`，无需自行定义
