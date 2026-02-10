## ADDED Requirements

### Requirement: Gateway 监听 WebSocket 端口
Gateway 服务 MUST 启动时监听配置文件中指定的 WebSocket 端口，接受客户端连接。

#### Scenario: 正常启动监听
- **WHEN** Gateway 服务启动
- **THEN** SHALL 在配置的 `wsPort` 上监听 WebSocket 连接请求

#### Scenario: 客户端成功连接
- **WHEN** 客户端通过 WebSocket 连接到 Gateway
- **THEN** Gateway SHALL 接受连接并分配一个 UUID 作为 `connId`

### Requirement: Gateway 管理客户端连接映射
Gateway MUST 使用 `Map<string, WebSocket>` 维护 `connId` 到 WebSocket 连接的映射关系。

#### Scenario: 新连接注册
- **WHEN** 客户端 WebSocket 连接建立
- **THEN** Gateway SHALL 将 `connId → WebSocket` 映射存入 Map

#### Scenario: 连接断开清理
- **WHEN** 客户端 WebSocket 连接断开
- **THEN** Gateway SHALL 从 Map 中移除该 `connId` 的映射

### Requirement: Gateway 通知 Lobby 客户端连接事件
Gateway MUST 在客户端连接建立和断开时，通过 TCP 向 Lobby 发送 `system` 类型消息。

#### Scenario: 客户端连接建立通知
- **WHEN** 客户端 WebSocket 连接建立
- **THEN** Gateway SHALL 向 Lobby 发送 `{ connId, type: "system", data: "connected" }`

#### Scenario: 客户端断开通知
- **WHEN** 客户端 WebSocket 连接断开
- **THEN** Gateway SHALL 向 Lobby 发送 `{ connId, type: "system", data: "disconnected" }`

### Requirement: Gateway 转发客户端请求到 Lobby
Gateway MUST 将客户端发送的 WebSocket 消息封装为 `request` 类型，通过 TCP 转发给 Lobby。

#### Scenario: 转发客户端消息
- **WHEN** Gateway 收到客户端 WebSocket text 消息
- **THEN** SHALL 将消息封装为 `{ connId, type: "request", data: "<原始消息>" }` 并通过 TCP 发送给 Lobby

### Requirement: Gateway 将 Lobby 响应回传客户端
Gateway MUST 接收 Lobby 通过 TCP 发送的 `response` 和 `push` 类型消息，根据 `connId` 找到对应的 WebSocket 连接并转发。

#### Scenario: 转发响应消息
- **WHEN** Gateway 从 TCP 收到 `type: "response"` 的消息
- **THEN** SHALL 根据 `connId` 查找 WebSocket 连接，将 `data` 字段内容发送给客户端

#### Scenario: 转发推送消息
- **WHEN** Gateway 从 TCP 收到 `type: "push"` 的消息
- **THEN** SHALL 根据 `connId` 查找 WebSocket 连接，将 `data` 字段内容发送给客户端

#### Scenario: 目标连接不存在
- **WHEN** Gateway 收到消息但 `connId` 对应的 WebSocket 连接不存在
- **THEN** SHALL 丢弃该消息并记录警告日志

### Requirement: Gateway 维护到 Lobby 的 TCP 连接
Gateway MUST 在启动时建立到 Lobby 的 TCP 长连接，所有客户端消息复用此连接。

#### Scenario: 启动时建立连接
- **WHEN** Gateway 服务启动
- **THEN** SHALL 根据配置文件中 Lobby 的 `tcpHost` 和 `tcpPort` 建立 TCP 连接

#### Scenario: TCP 连接断开自动重连
- **WHEN** Gateway 到 Lobby 的 TCP 连接断开
- **THEN** SHALL 自动尝试重连，使用指数退避策略（初始 1 秒，最大 30 秒）
