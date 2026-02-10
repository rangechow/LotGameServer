### Requirement: Lobby 监听 TCP 端口
Lobby 服务 MUST 启动时监听配置文件中指定的 TCP 端口，接受 Gateway 的连接。

#### Scenario: 正常启动监听
- **WHEN** Lobby 服务启动
- **THEN** SHALL 在配置的 `tcpPort` 上监听 TCP 连接请求

#### Scenario: 接受 Gateway 连接
- **WHEN** Gateway 通过 TCP 连接到 Lobby
- **THEN** Lobby SHALL 接受连接并开始接收帧数据

### Requirement: Lobby 使用新二进制协议
Lobby MUST 使用新的二进制帧协议（38 字节 header + protobuf payload）与 Gateway 通讯。

#### Scenario: 接收请求帧
- **WHEN** Lobby 收到 Gateway 发来的二进制帧
- **THEN** SHALL 解码 header 和 protobuf payload，分发到对应 handler

### Requirement: Lobby 使用插件化 Handler
Lobby MUST 使用消息框架的 Dispatcher 和插件化 handler 模块处理消息。

#### Scenario: 注册业务 handler
- **WHEN** Lobby 启动
- **THEN** SHALL 注册系统消息 handler（连接事件）和业务消息 handler（如 hello/echo）

#### Scenario: 处理 hello 请求
- **WHEN** Lobby 收到 TextRequest 消息且 text 为 "hello"
- **THEN** SHALL 通过 ctx.reply 回复 TextResponse 消息，text 为 "world"

#### Scenario: 处理其他请求
- **WHEN** Lobby 收到 TextRequest 消息且 text 不为 "hello"
- **THEN** SHALL 通过 ctx.reply 回复 TextResponse 消息，text 为原始内容（echo）

### Requirement: Lobby 处理客户端连接事件
Lobby MUST 维护在线客户端的 `logicId` 集合，根据系统消息更新。

#### Scenario: 客户端上线
- **WHEN** Lobby 收到 CLIENT_CONNECTED 帧（msgType=0x0001）
- **THEN** SHALL 将该 `logicId` 记录为在线状态

#### Scenario: 客户端下线
- **WHEN** Lobby 收到 CLIENT_DISCONNECTED 帧（msgType=0x0002）
- **THEN** SHALL 将该 `logicId` 从在线列表中移除

### Requirement: Lobby 主动推送消息
Lobby MUST 能够随时向指定客户端发送 TextResponse 消息。

#### Scenario: 主动推送给单个客户端
- **WHEN** 业务逻辑需要主动通知某个客户端
- **THEN** SHALL 编码 TextResponse 帧，通过 TCP 向 Gateway 发送

#### Scenario: 广播推送给所有在线客户端
- **WHEN** 业务逻辑需要向所有在线客户端广播消息
- **THEN** SHALL 遍历在线 `logicId` 集合，逐一发送 TextResponse 帧
