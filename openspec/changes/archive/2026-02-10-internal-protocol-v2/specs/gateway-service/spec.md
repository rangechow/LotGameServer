## MODIFIED Requirements

### Requirement: Gateway 使用新二进制协议
Gateway MUST 使用新的二进制帧协议（38 字节 header + protobuf payload）与后端服务通讯，替代旧的 JSON 帧协议。

#### Scenario: 转发客户端请求
- **WHEN** Gateway 收到 WebSocket 客户端消息
- **THEN** SHALL 编码为二进制帧（设置 msgType、logicId、traceId），通过 TCP 发送到 Lobby

#### Scenario: 转发后端响应
- **WHEN** Gateway 收到 Lobby 的响应帧
- **THEN** SHALL 解码 payload，根据 logicId 查找 WebSocket 连接，转发业务数据给客户端

### Requirement: Gateway 分配 logicId
Gateway MUST 为每个新 WebSocket 连接分配 uint64 自增 logicId，替代 UUID connId。

#### Scenario: 新连接分配 logicId
- **WHEN** WebSocket 客户端连接
- **THEN** SHALL 分配自增 logicId 并记录映射关系

### Requirement: Gateway 使用消息框架
Gateway MUST 使用消息框架的 Dispatcher 处理来自 Lobby 的消息。

#### Scenario: 注册响应处理 handler
- **WHEN** Gateway 启动
- **THEN** SHALL 注册处理 Lobby 响应和推送消息的 handler
