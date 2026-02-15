## MODIFIED Requirements

### Requirement: GatewayManager 共享公共包

GatewayManager SHALL 作为共享公共包（`packages/gateway-client/`），封装后端服务连接 Gateway 的通用逻辑。

#### Scenario: 各服务复用
- **WHEN** Lobby 服务使用 GatewayManager
- **THEN** SHALL 传入 `extractClientCmds(handlers)` 的结果作为 handledCmds
- **WHEN** Room 服务使用 GatewayManager
- **THEN** SHALL 传入 `extractClientCmds(handlers)` 的结果作为 handledCmds（当前无客户端 cmd 时结果为空数组）
