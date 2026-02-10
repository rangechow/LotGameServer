### Requirement: Lobby 监听 TCP 端口
Lobby 服务 MUST 启动时监听配置文件中指定的 TCP 端口，接受 Gateway 的连接。

#### Scenario: 正常启动监听
- **WHEN** Lobby 服务启动
- **THEN** SHALL 在配置的 `tcpPort` 上监听 TCP 连接请求

#### Scenario: 接受 Gateway 连接
- **WHEN** Gateway 通过 TCP 连接到 Lobby
- **THEN** Lobby SHALL 接受连接并开始接收帧数据

### Requirement: Lobby 按消息类型分发处理
Lobby MUST 根据收到消息的 `type` 字段分发到对应的处理逻辑。对于 `request` 类型，收到 `hello` MUST 回复 `world`，其他消息保持 echo 回复。

#### Scenario: 处理 request 类型 — hello 消息
- **WHEN** Lobby 收到 `type: "request"` 且 `data` 为 `hello` 的消息
- **THEN** SHALL 回复 `{ connId, type: "response", data: "world" }`

#### Scenario: 处理 request 类型 — 其他消息
- **WHEN** Lobby 收到 `type: "request"` 且 `data` 不为 `hello` 的消息
- **THEN** SHALL 回复 `{ connId, type: "response", data: "<原始消息>" }`（echo）

#### Scenario: 处理 system 类型
- **WHEN** Lobby 收到 `type: "system"` 的消息
- **THEN** SHALL 处理连接事件（如客户端上线/下线）

#### Scenario: 未知消息类型
- **WHEN** Lobby 收到未知 `type` 的消息
- **THEN** SHALL 丢弃该消息并记录警告日志

### Requirement: Lobby 处理客户端连接事件
Lobby MUST 维护在线客户端的 `connId` 集合，根据 system 消息更新。

#### Scenario: 客户端上线
- **WHEN** Lobby 收到 `{ type: "system", data: "connected" }` 消息
- **THEN** SHALL 将该 `connId` 记录为在线状态

#### Scenario: 客户端下线
- **WHEN** Lobby 收到 `{ type: "system", data: "disconnected" }` 消息
- **THEN** SHALL 将该 `connId` 从在线列表中移除，并清理关联状态

### Requirement: Lobby 发送响应消息
Lobby MUST 能够向指定客户端发送 `response` 类型消息，经 Gateway 转发给客户端。

#### Scenario: 响应客户端请求
- **WHEN** 业务处理器完成请求处理
- **THEN** SHALL 通过 TCP 向 Gateway 发送 `{ connId, type: "response", data: "<响应内容>" }`

### Requirement: Lobby 主动推送消息
Lobby MUST 能够随时向指定客户端发送 `push` 类型消息。

#### Scenario: 主动推送给单个客户端
- **WHEN** 业务逻辑需要主动通知某个客户端
- **THEN** SHALL 通过 TCP 向 Gateway 发送 `{ connId, type: "push", data: "<推送内容>" }`

#### Scenario: 广播推送给所有在线客户端
- **WHEN** 业务逻辑需要向所有在线客户端广播消息
- **THEN** SHALL 遍历在线 `connId` 集合，逐一发送 `push` 类型消息
