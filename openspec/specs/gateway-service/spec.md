### Requirement: Gateway 监听 WebSocket 端口
Gateway 服务 MUST 启动时监听配置文件中指定的 WebSocket 端口，接受客户端连接。

#### Scenario: 正常启动监听
- **WHEN** Gateway 服务启动
- **THEN** SHALL 在配置的 `wsPort` 上监听 WebSocket 连接请求

#### Scenario: 客户端成功连接
- **WHEN** 客户端通过 WebSocket 连接到 Gateway
- **THEN** Gateway SHALL 接受连接并分配一个 uint64 自增 `logicId`

### Requirement: Gateway 分配 logicId
Gateway MUST 为每个新 WebSocket 连接分配 uint64 自增 logicId。

#### Scenario: 新连接分配 logicId
- **WHEN** WebSocket 客户端连接
- **THEN** SHALL 分配自增 logicId 并记录映射关系

### Requirement: Gateway 管理客户端连接映射
Gateway MUST 使用 `Map<bigint, WebSocket>` 维护 `logicId` 到 WebSocket 连接的映射关系。

#### Scenario: 新连接注册
- **WHEN** 客户端 WebSocket 连接建立
- **THEN** Gateway SHALL 将 `logicId → WebSocket` 映射存入 Map

#### Scenario: 连接断开清理
- **WHEN** 客户端 WebSocket 连接断开
- **THEN** Gateway SHALL 从 Map 中移除该 `logicId` 的映射

### Requirement: Gateway 使用新二进制协议
Gateway MUST 使用新的二进制帧协议（38 字节 header + protobuf payload）与后端服务通讯。

#### Scenario: 转发客户端请求
- **WHEN** Gateway 收到 WebSocket 客户端消息
- **THEN** SHALL 编码为二进制帧（设置 msgType、logicId、traceId），通过 TCP 发送到 Lobby

#### Scenario: 转发后端响应
- **WHEN** Gateway 收到 Lobby 的响应帧
- **THEN** SHALL 解码 payload，根据 logicId 查找 WebSocket 连接，转发业务数据给客户端

### Requirement: Gateway 使用消息框架
Gateway MUST 通过 TcpClient 的 register 方法注册 handler，替代手动创建 Dispatcher。

#### Scenario: 注册响应处理 handler
- **WHEN** Gateway 启动
- **THEN** SHALL 通过 TcpClient.register() 注册处理 Lobby 响应和推送消息的 handler

### Requirement: Gateway 通知 Lobby 客户端连接事件
Gateway MUST 在客户端连接建立和断开时，通过 TCP 向 Lobby 发送系统消息帧。

#### Scenario: 客户端连接建立通知
- **WHEN** 客户端 WebSocket 连接建立
- **THEN** Gateway SHALL 向 Lobby 发送 CLIENT_CONNECTED 帧（msgType=0x0001）

#### Scenario: 客户端断开通知
- **WHEN** 客户端 WebSocket 连接断开
- **THEN** Gateway SHALL 向 Lobby 发送 CLIENT_DISCONNECTED 帧（msgType=0x0002）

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
