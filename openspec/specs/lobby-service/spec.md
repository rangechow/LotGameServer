### Requirement: Lobby 集成生命周期管理
Lobby MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。退出钩子 SHALL 通过各 system 的清理方法执行。

#### Scenario: 启动时安装生命周期管理
- **WHEN** Lobby 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

#### Scenario: 优雅关闭通过 system 清理
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 `GatewayManager.disconnectAll()` 断开所有网关连接
- **AND** SHALL 调用 `InternalNodeManager.disconnectAll()` 断开所有内部节点连接
- **AND** SHALL 调用 `ClientManager.clear()` 清空在线客户端状态

### Requirement: Lobby handler 使用 WsMsgCmd 键名

Lobby service 的 handler 注册 SHALL 通过 `createAllHandlers()` 返回 `HandlerDef[]` 完成 cmd 与 handler 的映射。各 handler 分布在独立的 handler 文件中，每个文件导出纯 handler 函数。

| 消息类型 | Handler 文件 | 导出函数 |
|----------|-------------|---------|
| TEXT_REQ | text.handler.ts | textHandler |
| CLICK_COORDINATE_REQ | click.handler.ts | clickHandler |
| MULTIPLY_REQ | multiply.handler.ts | multiplyHandler |
| LOGIN_REQ | login.handler.ts | loginHandler |
| HEARTBEAT_REQ | heartbeat.handler.ts | heartbeatHandler |
| LOGOUT_REQ | logout.handler.ts | logoutHandler |

系统消息（CLIENT_CONNECTED, CLIENT_DISCONNECTED, SERVICE_REGISTER_RESP）SHALL 在 index.ts 和 GatewayManager 中处理，不作为独立 handler 文件。

#### Scenario: createAllHandlers 返回映射
- **WHEN** 调用 `createAllHandlers()`
- **THEN** SHALL 返回 HandlerDef 数组，包含所有 6 个消息类型的映射

#### Scenario: Handler 注册
- **WHEN** `index.ts` 获取 `createAllHandlers()` 返回的 HandlerDef 数组
- **THEN** SHALL 遍历数组，对每个 gatewayClient 调用 `client.register(h.cmd, h.handler)`

#### Scenario: Multiply handler 从 Room 获取随机值
- **WHEN** 收到 `MULTIPLY_REQ` 消息
- **THEN** SHALL 通过 `fromBinary(MultiplyRequestSchema, payload)` 解码入参
- **AND** SHALL 通过 `internalNodeManager.getRequester('room').requestProto(SystemMsgType.GET_RANDOM_VALUE_REQ, {}, 0n)` 发送内部请求（自动编解码）
- **AND** SHALL 从 `resp.message.value` 获取已自动解码的随机值
- **AND** SHALL 通过 `ctx.replyProto(MsgType.MULTIPLY_RESP, { result })` 回复（自动编码）

#### Scenario: 获取随机值失败
- **WHEN** 内部请求 `GET_RANDOM_VALUE_REQ` 失败
- **THEN** SHALL 记录错误日志
- **AND** SHALL 通过 `ctx.replyProto(MsgType.MULTIPLY_RESP, { result: 0 })` 回复默认值

### Requirement: GatewayManager 使用共享公共包

Lobby SHALL 使用 `packages/gateway-client/` 中的共享 GatewayManager。客户端 cmd 列表 SHALL 通过 `extractClientCmds()` 从 handler 定义中自动提取，而非手动维护 `HANDLED_CMDS` 数组。

#### Scenario: 创建 GatewayManager
- **WHEN** Lobby 服务启动
- **THEN** SHALL 从 `packages/gateway-client/` 导入 GatewayManager
- **AND** SHALL 调用 `extractClientCmds(handlers)` 获取客户端 cmd 列表
- **AND** SHALL 将提取的 cmd 列表传入 GatewayManager

### Requirement: InternalNodeManager 管理内部服务连接

Lobby SHALL 使用 InternalNodeManager 管理到其他内部服务的 TCP 连接。

#### Scenario: 创建 InternalNodeManager
- **WHEN** Lobby 服务启动
- **THEN** SHALL 创建 InternalNodeManager，传入配置的 `internalNodes` 和需要监听的 response 消息类型
- **AND** SHALL 调用 `connectAll()` 连接所有配置的内部节点

#### Scenario: 优雅关闭时断开内部连接
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 `internalNodeManager.disconnectAll()`

### Requirement: ClientManager 管理在线客户端

ClientManager SHALL 作为服务级单例 system，封装在线客户端管理和消息推送逻辑：

- 维护 logicId → Player 的映射
- 处理客户端上线/下线事件
- 提供推送和广播能力（通过 GatewayManager 发送）
- 数据库持久化操作 SHALL 使用乐观锁（CAS）保证并发安全

#### Scenario: 客户端上线

- **WHEN** 调用 `addClient(logicId, gatewayNodeId)`
- **THEN** SHALL 从数据库加载玩家数据（包括 version）
- **AND** SHALL 创建 Player 记录并加入在线映射

#### Scenario: 客户端下线

- **WHEN** 调用 `removeClient(logicId)`
- **THEN** SHALL 从在线映射中移除该客户端

#### Scenario: 推送消息到指定客户端

- **WHEN** 调用 `pushTo(logicId, msgType, payload)`
- **THEN** SHALL 查找客户端所在的 Gateway
- **AND** SHALL 通过 GatewayManager 获取对应 TcpClient 发送消息

#### Scenario: 广播消息

- **WHEN** 调用 `broadcast(msgType, payload)`
- **THEN** SHALL 对所有在线客户端调用 pushTo

#### Scenario: 清理所有状态

- **WHEN** 调用 `clear()`
- **THEN** SHALL 清空所有在线客户端数据

#### Scenario: 持久化使用 casUpsert

- **WHEN** `upsertPlayer` 或 `setPlayerOffline` 写入数据库
- **THEN** SHALL 使用 `casUpsert` 替代无条件 `INSERT ... ON CONFLICT DO UPDATE`
- **AND** SHALL 传入 Player 当前持有的 version

#### Scenario: CAS 写入版本冲突

- **WHEN** `casUpsert` 返回 `{ success: false }`（版本冲突）
- **THEN** SHALL 记录 warn 级别日志，包含 logicId 和冲突信息

### Requirement: ClientManager 支持登出回调

ClientManager SHALL 提供 `performLogout(logicId)` 方法，执行通用登出逻辑（移除玩家 + 发送 NOTIFY_LOGOUT），供 logoutHandler 和心跳超时检测复用。

#### Scenario: performLogout 执行
- **WHEN** 调用 `performLogout(logicId)`
- **THEN** SHALL 从 players map 中移除该玩家
- **AND** SHALL 通过 gatewayManager 向对应 gateway 发送 NOTIFY_LOGOUT { logicId }

### Requirement: Player 数据模型

Player SHALL 定义在 `models/player.ts` 中，作为在线客户端的数据结构。

#### Scenario: Player 数据字段

- **WHEN** 创建 Player 记录
- **THEN** SHALL 包含 `logicId: bigint` 字段
- **AND** SHALL 包含 `gatewayNodeId: number` 字段
- **AND** SHALL 包含可选的 `version: number` 字段（运行时携带，不序列化到 protobuf）

#### Scenario: loadPlayer 返回 version

- **WHEN** 从数据库加载 Player
- **THEN** SHALL 同时读取 `version` 列的值
- **AND** SHALL 将 version 设置到 Player 实例的 `version` 字段

#### Scenario: version 不参与 protobuf 序列化

- **WHEN** 调用 `player.toBytes()`
- **THEN** version 字段 SHALL 不被包含在序列化结果中
- **AND** `Player.fromBytes()` 反序列化后 version SHALL 为 undefined

### Requirement: Lobby service-context 定义

Lobby SHALL 在 `systems/service-context.ts` 中定义服务上下文，导出 logger、internalNodeManager、clientManager 和 database 引用。

#### Scenario: service-context 内容
- **WHEN** 检查 lobby 的 `systems/service-context.ts`
- **THEN** SHALL 导出 `logger: Logger`
- **AND** SHALL 导出 `internalNodeManager: InternalNodeManager`
- **AND** SHALL 导出 `clientManager: ClientManager`
- **AND** SHALL 导出 `database`
- **AND** SHALL 导出 `initContext(deps)` 函数

#### Scenario: handler 访问 clientManager
- **WHEN** loginHandler/heartbeatHandler/logoutHandler 需要操作玩家状态
- **THEN** SHALL 通过 service-context 导入的 clientManager 访问

#### Scenario: index.ts 初始化 context
- **WHEN** Lobby 服务启动
- **THEN** SHALL 在创建 logger 和 internalNodeManager 后调用 `initContext({ logger, internalNodeManager })`
- **AND** SHALL 在调用 `createAllHandlers()` 之前完成初始化
