## ADDED Requirements

### Requirement: LogSvr 集成生命周期管理
LogSvr MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。

#### Scenario: 启动时安装生命周期管理
- **WHEN** LogSvr 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

### Requirement: LogSvr 退出时刷新并关闭日志流
LogSvr MUST 在退出钩子中关闭所有打开的日志文件 WriteStream，确保缓冲区数据写入磁盘。

#### Scenario: 关闭所有日志文件流
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 遍历 streams Map，对每个 WriteStream 调用 `end()` 并等待 `finish` 事件

#### Scenario: 缓冲数据不丢失
- **WHEN** 退出时有日志数据在 WriteStream 缓冲区中
- **THEN** SHALL 在 `end()` 调用后等待数据刷盘完成

### Requirement: LogSvr 退出时关闭 UDP socket
LogSvr MUST 在退出钩子中关闭 UDP socket，停止接收新的日志数据。

#### Scenario: 关闭 UDP socket
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 UDP server 的 `close()` 方法关闭 socket
