## ADDED Requirements

### Requirement: Lobby 集成生命周期管理
Lobby MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。

#### Scenario: 启动时安装生命周期管理
- **WHEN** Lobby 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

### Requirement: Lobby 退出时关闭 TCP Server
Lobby MUST 在退出钩子中关闭 TCP Server，断开所有 peer 连接。

#### Scenario: 优雅关闭 TCP Server
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 `server.stop()` 断开所有 peer 连接并关闭 TCP Server

#### Scenario: 清理在线客户端状态
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 清空在线客户端集合
