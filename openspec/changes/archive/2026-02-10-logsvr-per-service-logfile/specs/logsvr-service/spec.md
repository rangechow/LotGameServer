## MODIFIED Requirements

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
