### Requirement: Gateway 集成生命周期管理
Gateway MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。退出钩子 SHALL 通过各 system 的清理方法执行。

#### Scenario: 启动时安装生命周期管理
- **WHEN** Gateway 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

#### Scenario: 优雅关闭通过 system 清理
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 ClientConnection system 的清理方法关闭 WebSocket 服务
- **AND** SHALL 调用内部 TcpServer 的 stop() 方法关闭后端连接

### Requirement: Gateway 退出时关闭 WebSocket 服务
Gateway MUST 在退出钩子中通过 ClientConnection system 关闭 WebSocket 服务器。

#### Scenario: 优雅关闭 WebSocket 连接
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 通过 ClientConnection system 关闭 NetworkServerModule

#### Scenario: 客户端收到关闭原因
- **WHEN** Gateway 执行优雅退出
- **THEN** 客户端 SHALL 收到 WebSocket close frame，状态码为 1001（Going Away）

### Requirement: Gateway 退出时断开 TCP 客户端
Gateway MUST 在退出钩子中关闭内部 TcpServer。

#### Scenario: 关闭内部 TcpServer
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 `internalServer.stop()` 断开所有后端服务连接

### Requirement: ClientConnection system 管理客户端连接

ClientConnection SHALL 作为 Gateway 的服务级单例 system，封装所有客户端连接管理逻辑：

- logicId 分配（自增 bigint）
- connectionId ↔ logicId 双向映射
- **会话状态管理（SessionState）**
- 客户端连接/断开事件处理
- 广播客户端生命周期事件（CLIENT_CONNECTED / CLIENT_DISCONNECTED）到所有后端服务
- 提供 connId↔logicId 查询方法
- **提供会话状态查询和更新方法**

#### Scenario: 客户端连接时分配 logicId 和初始化状态
- **WHEN** 新 WebSocket 客户端连接
- **THEN** SHALL 分配一个自增 logicId
- **AND** SHALL 建立 connectionId ↔ logicId 双向映射
- **AND** SHALL 创建 ClientSession，state 初始化为 Authenticated（开发期跳过鉴权）

#### Scenario: 客户端断开时清理映射和定时器
- **WHEN** WebSocket 客户端断开
- **THEN** SHALL 从双向映射中移除该客户端
- **AND** SHALL 清理该 session 的断开定时器（如有）
- **AND** SHALL 设置 state 为 Disconnected

#### Scenario: 广播客户端生命周期事件
- **WHEN** 客户端连接或断开
- **THEN** SHALL 向所有已注册后端服务发送 CLIENT_CONNECTED 或 CLIENT_DISCONNECTED 消息

#### Scenario: 查询 logicId
- **WHEN** 调用 `getLogicId(connectionId)`
- **THEN** SHALL 返回对应的 logicId，若不存在返回 undefined

#### Scenario: 查询 connectionId
- **WHEN** 调用 `getConnectionId(logicId)`
- **THEN** SHALL 返回对应的 connectionId，若不存在返回 undefined

#### Scenario: 查询会话状态
- **WHEN** 调用 `getSession(logicId)`
- **THEN** SHALL 返回对应的 ClientSession（含 state），若不存在返回 undefined

#### Scenario: 更新会话状态
- **WHEN** 调用 `updateSessionState(logicId, newState)`
- **THEN** 对应 session 的 state SHALL 更新为 newState

### Requirement: UplinkRouter system 处理上行路由

UplinkRouter SHALL 作为 Gateway 的服务级单例 system，负责将客户端 WebSocket 消息路由到后端服务：

- 监听 WS transport 的 message 事件
- 解码 WS frame 提取 msgCmd 和 body
- 通过 ServiceRegistry 查找目标服务类型
- 通过一致性哈希选择后端实例
- 封装为内部 TCP frame 发送

#### Scenario: 上行消息路由
- **WHEN** 收到客户端 WebSocket 消息
- **THEN** SHALL 解码 WS frame
- **AND** SHALL 通过 ServiceRegistry 查找该 cmd 对应的服务类型
- **AND** SHALL 通过一致性哈希选择后端实例
- **AND** SHALL 封装为内部 TCP frame 发送到选中的后端

#### Scenario: 未知 cmd 丢弃
- **WHEN** 收到的 cmd 没有对应的已注册服务类型
- **THEN** SHALL 打印警告日志并丢弃消息

### Requirement: DownlinkRouter system 处理下行路由

DownlinkRouter SHALL 作为 Gateway 的服务级单例 system，负责将后端服务响应路由回客户端：

- 为已注册的 cmd 注册内部 TCP handler
- 将后端响应编码为 WS frame 发送到客户端

#### Scenario: 下行消息路由
- **WHEN** 收到后端服务的响应消息
- **THEN** SHALL 验证 destId 匹配本网关 nodeId
- **AND** SHALL 通过 ClientConnection 查找目标客户端 connectionId
- **AND** SHALL 编码为 WS frame 发送

#### Scenario: 注册下行 handler
- **WHEN** 后端服务注册并声明 cmds
- **THEN** SHALL 为每个 cmd 注册内部 TCP downlink handler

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

### Requirement: ClientSession 数据模型

ClientSession SHALL 定义在 `models/client-session.ts` 中，作为客户端连接的数据结构。

#### Scenario: ClientSession 数据字段
- **WHEN** 创建 ClientSession 记录
- **THEN** SHALL 包含 `connectionId: string` 字段
- **AND** SHALL 包含 `logicId: bigint` 字段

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
