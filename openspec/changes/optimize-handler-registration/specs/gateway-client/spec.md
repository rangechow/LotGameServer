## MODIFIED Requirements

### Requirement: 各服务复用

GatewayManager SHALL 被各后端服务复用。各服务的客户端 cmd 列表 SHALL 通过 `extractClientCmds()` 从 handler 定义中自动提取后传入，而非手动维护。

#### Scenario: Lobby 服务使用 GatewayManager
- **WHEN** Lobby 服务使用 GatewayManager
- **THEN** SHALL 传入 `extractClientCmds(handlers)` 的结果作为 handledCmds

#### Scenario: Room 服务使用 GatewayManager
- **WHEN** Room 服务使用 GatewayManager
- **THEN** SHALL 传入 `extractClientCmds(handlers)` 的结果作为 handledCmds（当前无客户端 cmd 时结果为空数组）
