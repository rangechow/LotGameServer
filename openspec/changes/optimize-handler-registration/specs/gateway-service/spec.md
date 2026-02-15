## MODIFIED Requirements

### Requirement: ServiceRegister handler 处理服务注册

SERVICE_REGISTER_REQ 的处理 SHALL 封装在独立的 handler 文件中，导出纯 handler 函数。handler 通过 service-context 获取 registry、downlinkRouter 等 system 依赖。cmd 与 handler 的映射 SHALL 在 `handlers/index.ts` 的 `createAllHandlers()` 中完成。

handler 职责：
- 解包注册请求
- 调用 ServiceRegistry 注册
- 管理注册超时（连接后未注册则断开）
- 注册成功后通知 DownlinkRouter 注册 downlink handler
- 回复 SERVICE_REGISTER_RESP

#### Scenario: 处理注册请求
- **WHEN** 收到 SERVICE_REGISTER_REQ
- **THEN** SHALL 通过 service-context 获取 registry 和 downlinkRouter
- **AND** SHALL 调用 ServiceRegistry.register()
- **AND** SHALL 回复 SERVICE_REGISTER_RESP

#### Scenario: 注册超时
- **WHEN** 后端服务连接后超过指定时间未发送 SERVICE_REGISTER_REQ
- **THEN** SHALL 强制断开该连接

#### Scenario: handler 注册方式
- **WHEN** Gateway 服务启动
- **THEN** SHALL 调用 `createAllHandlers()` 获取 HandlerDef 数组
- **AND** SHALL 遍历数组对 internalServer 调用 `server.register(h.cmd, h.handler)`

## ADDED Requirements

### Requirement: Gateway service-context 定义

Gateway SHALL 在 `systems/service-context.ts` 中定义服务上下文，导出该服务的 system 引用。

#### Scenario: service-context 内容
- **WHEN** 检查 gateway 的 `systems/service-context.ts`
- **THEN** SHALL 导出 `logger: Logger`
- **AND** SHALL 导出 `registry: ServiceRegistry`
- **AND** SHALL 导出 `downlinkRouter: DownlinkRouter`
- **AND** SHALL 导出 `peerNodeIds: Map<string, number>`
- **AND** SHALL 导出 `config: { nodeId: number }`
- **AND** SHALL 导出 `initContext(deps)` 函数

#### Scenario: index.ts 初始化 context
- **WHEN** Gateway 服务启动
- **THEN** SHALL 在创建完所有 systems 后调用 `initContext()`
- **AND** SHALL 在注册 handler 之前完成初始化
