## MODIFIED Requirements

### Requirement: LogSvr 使用公共日志级别常量
LogSvr MUST 从 `packages/logger/src` 导入 `LOG_LEVELS` 和 `LogLevel` 进行级别过滤，不再自行定义级别常量。

#### Scenario: 使用共享级别常量
- **WHEN** LogSvr 需要判断日志级别
- **THEN** SHALL 使用从 logger 模块导入的 `LOG_LEVELS` 常量进行比较

### Requirement: LogSvr 使用新配置模块
LogSvr MUST 使用 `packages/config/` 的 `loadConfig(schema)` 加载配置，使用自定义 zod schema 校验。

#### Scenario: 配置加载和校验
- **WHEN** LogSvr 启动
- **THEN** SHALL 定义 logsvr 的 zod schema，调用 `loadConfig(schema)` 获取校验后的配置
