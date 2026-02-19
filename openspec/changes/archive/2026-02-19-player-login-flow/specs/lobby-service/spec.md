## MODIFIED Requirements

### Requirement: Lobby handler 使用 WsMsgCmd 键名

Lobby service 的 handler 注册 SHALL 通过 `createAllHandlers()` 返回 `HandlerDef[]` 完成 cmd 与 handler 的映射。各 handler 分布在独立的 handler 文件中，每个文件导出纯 handler 函数。

| 消息类型 | Handler 文件 | 导出函数 |
|----------|-------------|---------|
| TEXT_REQ | text.handler.ts | textHandler |
| CLICK_COORDINATE_REQ | click.handler.ts | clickHandler |
| MULTIPLY_REQ | multiply.handler.ts | multiplyHandler |
| LOGIN_REQ | login.handler.ts | loginHandler |
| HEARTBEAT_REQ | heartbeat.handler.ts | heartbeatHandler |
| LOGOUT_REQ | logout.handler.ts | logoutHandler |

#### Scenario: createAllHandlers 返回映射
- **WHEN** 调用 `createAllHandlers()`
- **THEN** SHALL 返回 HandlerDef 数组，包含所有 6 个消息类型的映射

### Requirement: ClientManager 支持登出回调

ClientManager SHALL 提供 `performLogout(logicId)` 方法，执行通用登出逻辑（移除玩家 + 发送 NOTIFY_LOGOUT），供 logoutHandler 和心跳超时检测复用。

#### Scenario: performLogout 执行
- **WHEN** 调用 `performLogout(logicId)`
- **THEN** SHALL 从 players map 中移除该玩家
- **AND** SHALL 通过 gatewayManager 向对应 gateway 发送 NOTIFY_LOGOUT { logicId }

### Requirement: service-context 扩展

Lobby 的 service-context SHALL 额外导出 `clientManager` 和 `database` 引用，供 handler 访问。

#### Scenario: handler 访问 clientManager
- **WHEN** loginHandler/heartbeatHandler/logoutHandler 需要操作玩家状态
- **THEN** SHALL 通过 service-context 导入的 clientManager 访问
