## MODIFIED Requirements

### Requirement: Gateway 维护到 Lobby 的 TCP 连接
Gateway MUST 使用 network-module 的 TcpClient 建立到 Lobby 的 TCP 长连接，替代手写的 socket 创建和重连逻辑。所有客户端消息复用此连接。

#### Scenario: 启动时建立连接
- **WHEN** Gateway 服务启动
- **THEN** SHALL 创建 TcpClient 实例并调用 connect()，连接到配置的 Lobby tcpHost:tcpPort

#### Scenario: TCP 连接断开自动重连
- **WHEN** Gateway 到 Lobby 的 TCP 连接断开
- **THEN** SHALL 由 TcpClient 自动指数退避重连（初始 1 秒，最大 30 秒）

#### Scenario: 目标连接不存在
- **WHEN** Gateway 收到消息但 `logicId` 对应的 WebSocket 连接不存在
- **THEN** SHALL 丢弃该消息并记录警告日志

### Requirement: Gateway 使用消息框架
Gateway MUST 通过 TcpClient 的 register 方法注册 handler，替代手动创建 Dispatcher。

#### Scenario: 注册响应处理 handler
- **WHEN** Gateway 启动
- **THEN** SHALL 通过 TcpClient.register() 注册处理 Lobby 响应和推送消息的 handler
