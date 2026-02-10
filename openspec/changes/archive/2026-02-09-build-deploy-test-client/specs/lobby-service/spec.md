## MODIFIED Requirements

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
