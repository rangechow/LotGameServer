## MODIFIED Requirements

### Requirement: Lobby 监听 TCP 端口
Lobby MUST 使用 network-module 的 TcpServer 监听配置的 TCP 端口，替代手写的 net.createServer 逻辑。

#### Scenario: 正常启动监听
- **WHEN** Lobby 服务启动
- **THEN** SHALL 创建 TcpServer 实例并调用 start()，在配置的 `tcpPort` 上监听

#### Scenario: 接受 Gateway 连接
- **WHEN** Gateway 通过 TCP 连接到 Lobby
- **THEN** TcpServer SHALL 自动接受连接、创建 FrameDecoder，触发 onConnect 回调

### Requirement: Lobby 使用插件化 Handler
Lobby MUST 通过 TcpServer 的 register 方法注册 handler，替代手动创建 Dispatcher。

#### Scenario: 注册业务 handler
- **WHEN** Lobby 启动
- **THEN** SHALL 通过 TcpServer.register() 注册系统消息 handler（连接事件）和业务消息 handler

#### Scenario: 处理 hello 请求
- **WHEN** Lobby 收到 TextRequest 消息且 text 为 "hello"
- **THEN** SHALL 通过 ctx.reply 回复 TextResponse 消息，text 为 "world"

#### Scenario: 处理其他请求
- **WHEN** Lobby 收到 TextRequest 消息且 text 不为 "hello"
- **THEN** SHALL 通过 ctx.reply 回复 TextResponse 消息，text 为原始内容（echo）

### Requirement: Lobby 使用新二进制协议
Lobby MUST 通过 TcpServer 自动完成二进制帧协议的解码和分发，无需手动创建 FrameDecoder 和 Dispatcher。

#### Scenario: 接收请求帧
- **WHEN** Lobby 收到 Gateway 发来的二进制帧
- **THEN** TcpServer SHALL 自动解码 header 和 payload，分发到对应已注册的 handler
