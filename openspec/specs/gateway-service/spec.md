## ADDED Requirements

### Requirement: Gateway 集成生命周期管理
Gateway MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。

#### Scenario: 启动时安装生命周期管理
- **WHEN** Gateway 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

### Requirement: Gateway 退出时关闭 WebSocket 服务
Gateway MUST 在退出钩子中关闭 WebSocket 服务器，对所有已连接客户端发送标准关闭帧。

#### Scenario: 优雅关闭 WebSocket 连接
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 对每个已连接的 WebSocket 调用 `ws.close(1001, 'server shutting down')`，然后关闭 WebSocketServer

#### Scenario: 客户端收到关闭原因
- **WHEN** Gateway 执行优雅退出
- **THEN** 客户端 SHALL 收到 WebSocket close frame，状态码为 1001（Going Away）

### Requirement: Gateway 退出时断开 TCP 客户端
Gateway MUST 在退出钩子中断开到 Lobby 的 TCP 连接。

#### Scenario: 断开 Lobby 连接
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 `lobbyClient.disconnect()` 断开 TCP 连接并阻止自动重连
