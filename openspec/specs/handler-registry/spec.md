### Requirement: HandlerDef 类型定义

`packages/handler-registry/` SHALL 导出 `HandlerDef` 接口，描述一个 cmd 与 handler 函数的绑定关系。

#### Scenario: HandlerDef 结构
- **WHEN** 定义一个 HandlerDef
- **THEN** SHALL 包含 `cmd: number` 字段（uint32 命令码）
- **AND** SHALL 包含 `handler` 字段，签名为 `(header: Header, payload: Buffer, ctx: HandlerContext) => Promise<void> | void`

### Requirement: extractClientCmds 纯函数

`packages/handler-registry/` SHALL 导出 `extractClientCmds` 纯函数，从 `HandlerDef[]` 中筛选出客户端协议的 cmd 列表。

#### Scenario: 筛选客户端 cmd
- **WHEN** 调用 `extractClientCmds(handlers)` 传入 HandlerDef 数组
- **THEN** SHALL 返回所有 `isClientServer(h.cmd) === true` 的 cmd 及其对应响应 cmd 组成的 `number[]`

#### Scenario: 响应命令自动包含
- **WHEN** HandlerDef 数组中包含请求命令
- **THEN** SHALL 同时包含对应的响应命令（请求命令 + 1）

#### Scenario: 内部协议 cmd 被排除
- **WHEN** HandlerDef 数组中包含 ProtocolType 为 INTERNAL (T=0) 的 cmd
- **THEN** SHALL NOT 包含在返回结果中

#### Scenario: 空数组输入
- **WHEN** 调用 `extractClientCmds([])` 传入空数组
- **THEN** SHALL 返回空数组 `[]`

### Requirement: handler-registry 包位置

handler-registry SHALL 作为共享公共包位于 `packages/handler-registry/src/`，供所有服务使用。

#### Scenario: 多服务引用
- **WHEN** lobby、room、gateway 服务需要使用 HandlerDef 类型或 extractClientCmds 函数
- **THEN** SHALL 从 `packages/handler-registry/src` 导入