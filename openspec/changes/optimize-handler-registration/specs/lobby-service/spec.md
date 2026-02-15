## MODIFIED Requirements

### Requirement: Lobby handler 使用 WsMsgCmd 键名

Lobby service 的 handler 注册 SHALL 通过 `createAllHandlers()` 返回 `HandlerDef[]` 完成 cmd 与 handler 的映射。各 handler 分布在独立的 handler 文件中，每个文件导出纯 handler 函数。

| 消息类型 | Handler 文件 | 导出函数 |
|----------|-------------|---------|
| TEXT_REQ | text.handler.ts | textHandler |
| CLICK_COORDINATE_REQ | click.handler.ts | clickHandler |
| MULTIPLY_REQ | multiply.handler.ts | multiplyHandler |

系统消息（CLIENT_CONNECTED, CLIENT_DISCONNECTED, SERVICE_REGISTER_RESP）SHALL 在 index.ts 和 GatewayManager 中处理，不作为独立 handler 文件。

#### Scenario: createAllHandlers 返回映射
- **WHEN** 调用 `createAllHandlers()`
- **THEN** SHALL 返回 HandlerDef 数组，包含 `MsgType.TEXT_REQ` → textHandler、`MsgType.CLICK_COORDINATE_REQ` → clickHandler、`MsgType.MULTIPLY_REQ` → multiplyHandler 的映射

#### Scenario: Handler 注册
- **WHEN** `index.ts` 获取 `createAllHandlers()` 返回的 HandlerDef 数组
- **THEN** SHALL 遍历数组，对每个 gatewayClient 调用 `client.register(h.cmd, h.handler)`

#### Scenario: Multiply handler 从 Room 获取随机值
- **WHEN** 收到 `MULTIPLY_REQ` 消息
- **THEN** SHALL 通过 service-context 获取 internalNodeManager
- **AND** SHALL 发送 `GET_RANDOM_VALUE_REQ` 并 await 响应
- **AND** SHALL 返回 `msg.value * randomValue` 作为 MULTIPLY_RESP

### Requirement: GatewayManager 使用共享公共包

Lobby SHALL 使用 `packages/gateway-client/` 中的共享 GatewayManager。客户端 cmd 列表 SHALL 通过 `extractClientCmds()` 从 handler 定义中自动提取，而非手动维护 `HANDLED_CMDS` 数组。

#### Scenario: 创建 GatewayManager
- **WHEN** Lobby 服务启动
- **THEN** SHALL 从 `packages/gateway-client/` 导入 GatewayManager
- **AND** SHALL 调用 `extractClientCmds(handlers)` 获取客户端 cmd 列表
- **AND** SHALL 将提取的 cmd 列表传入 GatewayManager

## ADDED Requirements

### Requirement: Lobby service-context 定义

Lobby SHALL 在 `systems/service-context.ts` 中定义服务上下文，导出 logger 和 internalNodeManager 引用。

#### Scenario: service-context 内容
- **WHEN** 检查 lobby 的 `systems/service-context.ts`
- **THEN** SHALL 导出 `logger: Logger`
- **AND** SHALL 导出 `internalNodeManager: InternalNodeManager`
- **AND** SHALL 导出 `initContext(deps)` 函数

#### Scenario: index.ts 初始化 context
- **WHEN** Lobby 服务启动
- **THEN** SHALL 在创建 logger 和 internalNodeManager 后调用 `initContext({ logger, internalNodeManager })`
- **AND** SHALL 在调用 `createAllHandlers()` 之前完成初始化

## REMOVED Requirements

### Requirement: HANDLED_CMDS 声明
**Reason**: 客户端 cmd 通过 `extractClientCmds()` 从 handler 定义中自动提取，不再需要手动维护列表。
**Migration**: 使用 `extractClientCmds(createAllHandlers())` 替代 `HANDLED_CMDS` 常量。
