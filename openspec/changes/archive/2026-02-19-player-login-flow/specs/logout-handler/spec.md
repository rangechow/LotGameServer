## ADDED Requirements

### Requirement: logout handler 注册

Lobby 的 `createAllHandlers()` SHALL 包含 LOGOUT_REQ → logoutHandler 的映射。

#### Scenario: handler 注册
- **WHEN** 调用 `createAllHandlers()`
- **THEN** 返回的 HandlerDef 数组 SHALL 包含 `{ cmd: MsgType.LOGOUT_REQ, handler: logoutHandler }`

### Requirement: 主动登出流程

logoutHandler SHALL 执行玩家登出逻辑：
- 从 ClientManager 移除玩家
- 向 Gateway 发送 NOTIFY_LOGOUT
- 回复 LogoutResponse

#### Scenario: 玩家主动登出
- **WHEN** 收到已登录玩家的 LogoutRequest
- **THEN** SHALL 从 ClientManager 移除该玩家
- **AND** SHALL 向 Gateway 发送 NOTIFY_LOGOUT { logicId }
- **AND** SHALL 回复 LogoutResponse { ret: 0 }

#### Scenario: 未登录玩家登出
- **WHEN** 收到未在 ClientManager 中注册的 logicId 的 LogoutRequest
- **THEN** SHALL 回复 LogoutResponse { ret: 0 }（幂等处理）

### Requirement: 心跳超时登出

心跳超时触发的登出 SHALL 执行与主动登出相同的逻辑（从 ClientManager 移除 + 发送 NOTIFY_LOGOUT），但不回复 LogoutResponse（客户端可能已断线）。

#### Scenario: 心跳超时登出
- **WHEN** 心跳超时检测发现某玩家超时
- **THEN** SHALL 从 ClientManager 移除该玩家
- **AND** SHALL 向 Gateway 发送 NOTIFY_LOGOUT { logicId }
- **AND** SHALL 记录日志说明超时登出原因

### Requirement: 断开连接时的登出

当 CLIENT_DISCONNECTED 事件发生时，如果玩家已登录，SHALL 执行登出清理（从 ClientManager 移除），但不发送 NOTIFY_LOGOUT（因为连接已断开，Gateway 自行清理会话）。

#### Scenario: 已登录玩家断开连接
- **WHEN** 已登录玩家的 WebSocket 连接断开（收到 CLIENT_DISCONNECTED）
- **THEN** SHALL 从 ClientManager 移除该玩家
- **AND** SHALL 不发送 NOTIFY_LOGOUT（Gateway 会自行清理）
