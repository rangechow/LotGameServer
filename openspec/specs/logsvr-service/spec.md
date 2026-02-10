### Requirement: LogSvr 监听 UDP 端口接收日志
LogSvr MUST 启动时监听配置文件中指定的 UDP 端口，接收各服务发送的日志数据。

#### Scenario: 正常启动监听
- **WHEN** LogSvr 服务启动
- **THEN** SHALL 在配置的 `udpPort` 上监听 UDP 数据包

#### Scenario: 接收日志数据
- **WHEN** LogSvr 收到一个 UDP 数据包
- **THEN** SHALL 将数据包内容解析为 UTF-8 文本日志行

### Requirement: LogSvr 二次级别过滤
LogSvr MUST 根据自身配置的日志级别对收到的日志进行二次过滤，低于配置级别的日志不写入文件。

#### Scenario: 过滤低级别日志
- **WHEN** LogSvr 配置级别为 `warn`，收到 `INFO` 级别日志
- **THEN** SHALL 丢弃该日志，不写入文件

#### Scenario: 通过高级别日志
- **WHEN** LogSvr 配置级别为 `warn`，收到 `ERROR` 级别日志
- **THEN** SHALL 将该日志写入当前日志文件

### Requirement: LogSvr 按日期轮转日志文件
LogSvr MUST 按日期将日志写入不同文件，文件名格式为 `app-YYYY-MM-DD.log`。

#### Scenario: 写入当日日志文件
- **WHEN** LogSvr 在 2025-01-15 收到日志
- **THEN** SHALL 将日志追加写入 `logs/app-2025-01-15.log`

#### Scenario: 跨日期切换文件
- **WHEN** 日期从 2025-01-15 变为 2025-01-16
- **THEN** SHALL 关闭旧文件句柄，创建并写入 `logs/app-2025-01-16.log`

### Requirement: LogSvr 日志文件目录
LogSvr MUST 将日志文件写入配置指定的目录，目录不存在时自动创建。

#### Scenario: 日志目录不存在
- **WHEN** LogSvr 启动且配置的日志目录不存在
- **THEN** SHALL 自动创建该目录

#### Scenario: 日志目录已存在
- **WHEN** LogSvr 启动且配置的日志目录已存在
- **THEN** SHALL 直接使用，继续追加写入

### Requirement: LogSvr 控制台输出
LogSvr MUST 在接收到日志时同时输出到控制台（stdout），便于开发调试。

#### Scenario: 控制台输出
- **WHEN** LogSvr 收到一条通过级别过滤的日志
- **THEN** SHALL 将该日志同时输出到控制台和写入文件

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
