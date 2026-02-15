## 1. 新建 handler-registry 公共包

- [x] 1.1 创建 `packages/handler-registry/src/index.ts`，导出 `HandlerDef` 接口和 `extractClientCmds` 纯函数

## 2. Lobby 服务改造

- [x] 2.1 创建 `services/lobby/src/systems/service-context.ts`，导出 logger、internalNodeManager 和 initContext()
- [x] 2.2 改造 `services/lobby/src/handlers/text.handler.ts`：从导出注册函数改为导出纯 handler 函数 textHandler，通过 import service-context 获取 logger
- [x] 2.3 改造 `services/lobby/src/handlers/click.handler.ts`：同上模式，导出 clickHandler
- [x] 2.4 改造 `services/lobby/src/handlers/multiply.handler.ts`：导出 multiplyHandler，通过 service-context 获取 logger 和 internalNodeManager
- [x] 2.5 改造 `services/lobby/src/handlers/index.ts`：导出 createAllHandlers() 无参函数，返回 HandlerDef[] 映射 cmd → handler
- [x] 2.6 改造 `services/lobby/src/index.ts`：调用 initContext()，用 createAllHandlers() + extractClientCmds() 替代 HANDLED_CMDS，遍历注册 handler

## 3. Room 服务改造

- [x] 3.1 创建 `services/room/src/systems/service-context.ts`，导出 logger、randomValueSystem 和 initContext()
- [x] 3.2 改造 `services/room/src/handlers/get-random-value.handler.ts`：导出纯 handler 函数，通过 service-context 获取依赖
- [x] 3.3 创建 `services/room/src/handlers/index.ts`：导出 createAllHandlers() 返回 HandlerDef[]
- [x] 3.4 改造 `services/room/src/index.ts`：调用 initContext()，用 createAllHandlers() + extractClientCmds() 注册 handler

## 4. Gateway 服务改造

- [x] 4.1 创建 `services/gateway/src/systems/service-context.ts`，导出 logger、registry、downlinkRouter、peerNodeIds、config 和 initContext()
- [x] 4.2 改造 `services/gateway/src/handlers/service-register.handler.ts`：导出纯 handler 函数，通过 service-context 获取依赖；连接/断开生命周期钩子保留在 handler 文件中或迁移到 index.ts
- [x] 4.3 创建 `services/gateway/src/handlers/index.ts`：导出 createAllHandlers() 返回 HandlerDef[]
- [x] 4.4 改造 `services/gateway/src/index.ts`：调用 initContext()，用 createAllHandlers() 遍历注册 handler

## 5. 验证

- [x] 5.1 启动 gateway + lobby + room 三个服务，验证服务注册、客户端消息收发、multiply 跨服务调用均正常
