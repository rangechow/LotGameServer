## MODIFIED Requirements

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
