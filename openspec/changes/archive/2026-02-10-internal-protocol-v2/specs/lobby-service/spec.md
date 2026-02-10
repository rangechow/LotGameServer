## MODIFIED Requirements

### Requirement: Lobby 使用新二进制协议
Lobby MUST 使用新的二进制帧协议（38 字节 header + protobuf payload）与 Gateway 通讯。

#### Scenario: 接收请求帧
- **WHEN** Lobby 收到 Gateway 发来的二进制帧
- **THEN** SHALL 解码 header 和 protobuf payload，分发到对应 handler

### Requirement: Lobby 使用插件化 Handler
Lobby MUST 使用消息框架的 Dispatcher 和插件化 handler 模块处理消息，替代硬编码 switch 分发。

#### Scenario: 注册业务 handler
- **WHEN** Lobby 启动
- **THEN** SHALL 注册系统消息 handler（连接事件）和业务消息 handler（如 hello/echo）

#### Scenario: 处理 hello 请求
- **WHEN** Lobby 收到 TextRequest 消息且 text 为 "hello"
- **THEN** SHALL 通过 ctx.reply 回复 TextResponse 消息，text 为 "world"
