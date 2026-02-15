## Why

当前后端 handler 注册机制存在三个问题：(1) systems 是服务级单例，但每个 handler 注册函数需要手动传入不同的 system 依赖组合，签名不统一且冗余；(2) handler 文件导出的是"注册函数"而非纯粹的 handler，注册逻辑与业务逻辑耦合；(3) 每个服务需要手动维护 `HANDLED_CMDS` 列表告知 Gateway 哪些 cmd 是客户端使用的，但 cmd 的 uint32 编码中 ProtocolType 位（T=1 表示 client-server）已经携带了这个信息，造成重复声明。

## What Changes

- **BREAKING**: handler 注册函数签名变更 — 各 handler 文件不再导出 `registerXxxHandler(client, logger, ...)` 形式的注册函数，改为导出 `{ cmd, handler }` 定义对象，由统一的注册机制完成绑定
- **BREAKING**: `registerAllHandlers` 函数签名变更 — 不再接收 `(client, deps)` 参数，改为返回 handler 定义列表，由 `index.ts` 统一注册到 client/server
- 引入服务级 `HandlerRegistry` — 收集所有 handler 定义，提供统一注册到 TcpClient/TcpServer 的方法，并能自动从 cmd 编码中提取客户端 cmd 列表
- 移除 `HANDLED_CMDS` 手动列表 — 利用 `isClientServer(cmd)` 从已注册的 handler cmd 中自动筛选客户端命令，传递给 GatewayManager
- handler 文件中的 system 依赖通过闭包捕获（由 `index.ts` 在创建 handler 时注入），而非通过注册函数参数传递

## Capabilities

### New Capabilities

- `handler-registry`: 服务级 handler 注册表，统一收集 handler 定义、自动提取客户端 cmd 列表、提供批量注册到网络实例的方法

### Modified Capabilities

- `service-directory-structure`: Handler 文件约定变更 — handler 文件导出格式从注册函数改为 handler 定义对象，`registerAllHandlers` 改为返回 handler 定义列表
- `lobby-service`: 移除 HANDLED_CMDS 手动列表，handler 注册方式变更为通过 HandlerRegistry 统一管理
- `room-service`: handler 注册方式变更为通过 HandlerRegistry 统一管理
- `gateway-client`: GatewayManager 不再接收 handledCmds 构造参数，改为从 HandlerRegistry 自动获取客户端 cmd 列表
- `gateway-service`: ServiceRegister handler 同样适配新的 handler 定义格式

## Impact

- **packages/gateway-client/**: GatewayManager 构造函数签名变更，移除 `handledCmds` 参数
- **services/lobby/src/handlers/**: 所有 handler 文件（text、click、multiply）改为导出定义对象
- **services/lobby/src/index.ts**: 移除 HANDLED_CMDS，使用 HandlerRegistry 统一注册
- **services/room/src/**: handler 和 index.ts 适配新模式
- **services/gateway/src/handlers/**: service-register handler 适配新格式
- **packages/protocol/src/**: 可能需要导出 `isClientServer` 工具函数供服务层使用
