## MODIFIED Requirements

### Requirement: Handler 文件约定

每个业务消息类型 SHALL 有独立的 handler 文件，文件名格式为 `<name>.handler.ts`。handler 文件 SHALL 导出一个纯 handler 函数，签名为 `(header: Header, payload: Buffer, ctx: HandlerContext) => Promise<void> | void`。handler 函数的职责仅限于：解包请求参数、调用 system 方法、组装并发送响应。handler 函数通过 import `systems/service-context` 获取 system 依赖。

对于有多个 handler 的服务，`handlers/index.ts` SHALL 导出一个 `createAllHandlers()` 函数，返回 `HandlerDef[]` 数组，将 cmd 与 handler 函数配对。该函数 SHALL 无参数（依赖通过 service-context 模块解决）。

#### Scenario: handler 文件结构
- **WHEN** 新增一个业务消息处理
- **THEN** SHALL 在 `handlers/` 目录下创建 `<name>.handler.ts` 文件
- **AND** SHALL 导出一个纯 handler 函数
- **AND** 该函数 SHALL 通过 import `systems/service-context` 获取所需的 system 依赖

#### Scenario: 统一注册入口
- **WHEN** 服务有多个 handler 文件
- **THEN** SHALL 在 `handlers/index.ts` 中导出 `createAllHandlers()` 函数
- **AND** 该函数 SHALL 返回 `HandlerDef[]` 数组，将 cmd 与 handler 配对
- **AND** 该函数 SHALL 无参数

## ADDED Requirements

### Requirement: service-context 模块约定

每个服务 SHALL 在 `systems/service-context.ts` 中定义服务级上下文模块，导出该服务的 system 单例引用和 `initContext()` 初始化函数。

#### Scenario: service-context 结构
- **WHEN** 检查 `systems/service-context.ts` 文件
- **THEN** SHALL 使用 `export let` 导出各 system 引用
- **AND** SHALL 导出 `initContext(deps)` 函数用于写入 system 引用

#### Scenario: initContext 调用时机
- **WHEN** 服务启动
- **THEN** `index.ts` SHALL 在创建完所有 systems 后、注册 handler 之前调用 `initContext()`

#### Scenario: handler 引用 service-context
- **WHEN** handler 文件需要使用 system 依赖
- **THEN** SHALL 通过 `import { xxx } from '../systems/service-context'` 获取
- **AND** SHALL NOT 通过函数参数接收 system 依赖
