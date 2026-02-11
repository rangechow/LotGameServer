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

### Requirement: LogSvr 日志文件按服务名和小时分文件
LogSvr MUST 根据消息中的 processName 字段，将不同服务的日志写入各自的文件，文件名包含小时粒度。

#### Scenario: 按服务名分文件
- **WHEN** LogSvr 收到 processName 为 `gateway` 的日志消息
- **THEN** SHALL 写入 `gateway-{YYYYMMDDHH}.log` 文件

#### Scenario: 小时轮转
- **WHEN** 当前小时变更（如从 22 点到 23 点）
- **THEN** SHALL 关闭旧小时的 WriteStream，创建新小时的文件

#### Scenario: 多服务并发写入
- **WHEN** 同时收到来自 gateway、lobby、logsvr 的日志消息
- **THEN** SHALL 分别写入各自的 `{processName}-{YYYYMMDDHH}.log` 文件

#### Scenario: 无法解析 processName
- **WHEN** 收到格式不符的消息（少于 3 个 pipe 分隔字段）
- **THEN** SHALL 使用 `unknown` 作为 processName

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
