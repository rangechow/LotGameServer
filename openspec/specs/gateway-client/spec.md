### Requirement: GatewayManager 共享公共包

GatewayManager SHALL 作为共享公共包（`packages/gateway-client/`），封装后端服务连接 Gateway 的通用逻辑。

#### Scenario: 构造函数参数化
- **WHEN** 创建 GatewayManager 实例
- **THEN** SHALL 接收 config（nodeId、serviceType、serviceId、gateways）、logger 和 handledCmds 参数
- **AND** handledCmds 默认为空数组

#### Scenario: 创建网关连接
- **WHEN** GatewayManager 初始化
- **THEN** SHALL 根据配置为每个 gateway 地址创建一个 TcpClient 实例

#### Scenario: 连接时自动注册
- **WHEN** TcpClient 连接到 Gateway 成功
- **THEN** SHALL 自动发送 SERVICE_REGISTER_REQ，包含 serviceType、serviceId 和 handledCmds

#### Scenario: 注册成功
- **WHEN** 收到 SERVICE_REGISTER_RESP 且 code === 0
- **THEN** SHALL 将 gatewayNodeId 与 TcpClient 建立映射

#### Scenario: 断开时清理
- **WHEN** TcpClient 与 Gateway 断开
- **THEN** SHALL 从映射中移除该 Gateway

#### Scenario: 查询网关连接
- **WHEN** 调用 `getGatewayClient(nodeId)`
- **THEN** SHALL 返回对应的 TcpClient 实例，若不存在返回 undefined

#### Scenario: 各服务复用
- **WHEN** Lobby 服务使用 GatewayManager
- **THEN** SHALL 传入 `extractClientCmds(handlers)` 的结果作为 handledCmds
- **WHEN** Room 服务使用 GatewayManager
- **THEN** SHALL 传入 `extractClientCmds(handlers)` 的结果作为 handledCmds（当前无客户端 cmd 时结果为空数组）
