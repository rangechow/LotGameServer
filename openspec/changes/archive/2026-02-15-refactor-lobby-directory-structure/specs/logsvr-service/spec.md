## MODIFIED Requirements

### Requirement: LogSvr 集成生命周期管理
LogSvr MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。退出钩子 SHALL 通过各 system 的清理方法执行。

#### Scenario: 启动时安装生命周期管理
- **WHEN** LogSvr 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

#### Scenario: 优雅关闭通过 system 清理
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 LogReceiver system 的 close() 方法关闭 UDP socket
- **AND** SHALL 调用 LogWriter system 的 close() 方法刷新并关闭所有日志文件流

### Requirement: LogSvr 退出时刷新并关闭日志流
LogSvr MUST 在退出钩子中通过 LogWriter system 关闭所有打开的日志文件 WriteStream，确保缓冲区数据写入磁盘。

#### Scenario: 关闭所有日志文件流
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 LogWriter system 的 close() 方法
- **AND** close() SHALL 遍历所有 WriteStream，对每个调用 `end()` 并等待 `finish` 事件

#### Scenario: 缓冲数据不丢失
- **WHEN** 退出时有日志数据在 WriteStream 缓冲区中
- **THEN** SHALL 在 `end()` 调用后等待数据刷盘完成

### Requirement: LogSvr 退出时关闭 UDP socket
LogSvr MUST 在退出钩子中通过 LogReceiver system 关闭 UDP socket，停止接收新的日志数据。

#### Scenario: 关闭 UDP socket
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 LogReceiver system 的 close() 方法关闭 UDP socket

## ADDED Requirements

### Requirement: LogReceiver system 管理 UDP 接收

LogReceiver SHALL 作为 LogSvr 的服务级单例 system，封装 UDP 日志接收和解析过滤逻辑：

- 创建 UDP socket 并绑定端口
- 接收日志消息并解析字段（level、processName）
- 按日志级别过滤
- 将通过过滤的消息转发给 LogWriter 写入

#### Scenario: 接收并解析日志
- **WHEN** 收到 UDP 日志消息
- **THEN** SHALL 解析消息中的 level 和 processName 字段

#### Scenario: 日志级别过滤
- **WHEN** 消息的日志级别低于配置的最低级别
- **THEN** SHALL 丢弃该消息

#### Scenario: 转发到 LogWriter
- **WHEN** 消息通过级别过滤
- **THEN** SHALL 调用 LogWriter 的 write() 方法写入

#### Scenario: 关闭 UDP socket
- **WHEN** 调用 close()
- **THEN** SHALL 关闭 UDP socket 并返回 Promise

### Requirement: LogWriter system 管理日志文件写入

LogWriter SHALL 作为 LogSvr 的服务级单例 system，封装按服务按小时的文件轮转写入逻辑：

- 维护 WriteStream 池，按 `{processName}-{hourStr}` 键管理
- 小时切换时自动关闭旧流、创建新流
- 同时写入文件和 stdout

#### Scenario: 写入日志
- **WHEN** 调用 write(processName, line)
- **THEN** SHALL 获取或创建对应的 WriteStream
- **AND** SHALL 写入文件和 stdout

#### Scenario: 小时轮转
- **WHEN** 当前小时与已有流的小时不同
- **THEN** SHALL 关闭旧 WriteStream
- **AND** SHALL 创建新的 WriteStream（文件名包含新小时标识）

#### Scenario: 关闭所有流
- **WHEN** 调用 close()
- **THEN** SHALL 遍历所有 WriteStream 调用 end() 并等待完成
- **AND** SHALL 返回 Promise
