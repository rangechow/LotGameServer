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

Lobby service 的 HANDLED_CMDS 和 handler 注册 SHALL 使用从 game-shared 合并后的 WsMsgCmd 键名。各 handler 分布在独立的 handler 文件中。

| 消息类型 | Handler 文件 |
|----------|-------------|
| TEXT_REQ / TEXT_RESP | text.handler.ts |
| CLICK_COORDINATE_REQ / CLICK_COORDINATE_RESP | click.handler.ts |
| MULTIPLY_REQ / MULTIPLY_RESP | multiply.handler.ts |

系统消息（CLIENT_CONNECTED, CLIENT_DISCONNECTED, SERVICE_REGISTER_RESP）SHALL 在 GatewayManager 和 ClientManager 中处理，不作为独立 handler 文件。

#### Scenario: HANDLED_CMDS 声明
- **WHEN** 检查 HANDLED_CMDS 数组
- **THEN** SHALL 包含 `MsgType.TEXT_REQ`, `MsgType.TEXT_RESP`, `MsgType.CLICK_COORDINATE_REQ`, `MsgType.CLICK_COORDINATE_RESP`, `MsgType.MULTIPLY_REQ`, `MsgType.MULTIPLY_RESP`

#### Scenario: Handler 注册
- **WHEN** `registerAllHandlers(client, deps)` 被调用
- **THEN** SHALL 在 `MsgType.TEXT_REQ` 上注册 text handler
- **AND** SHALL 在 `MsgType.CLICK_COORDINATE_REQ` 上注册 click coordinate handler
- **AND** SHALL 在 `MsgType.MULTIPLY_REQ` 上注册 multiply handler（async）
- **AND** 各 handler 的 `ctx.reply()` SHALL 使用对应的 `MsgType.XXX_RESP` 键

#### Scenario: Multiply handler 从 Room 获取随机值
- **WHEN** 收到 `MULTIPLY_REQ` 消息
- **THEN** SHALL 通过 InternalNodeManager 获取 room 的 MessageRequester
- **AND** SHALL 发送 `GET_RANDOM_VALUE_REQ` 并 await 响应
- **AND** SHALL 返回 `msg.value * randomValue` 作为 MULTIPLY_RESP

### Requirement: GatewayManager 使用共享公共包

Lobby SHALL 使用 `packages/gateway-client/` 中的共享 GatewayManager，传入 HANDLED_CMDS 列表。

#### Scenario: 创建 GatewayManager
- **WHEN** Lobby 服务启动
- **THEN** SHALL 从 `packages/gateway-client/` 导入 GatewayManager
- **AND** SHALL 传入 HANDLED_CMDS 包含所有客户端 cmd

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

#### Scenario: 客户端上线
- **WHEN** 调用 `addClient(logicId, gatewayNodeId)`
- **THEN** SHALL 创建 Player 记录并加入在线映射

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

### Requirement: Player 数据模型

Player SHALL 定义在 `models/player.ts` 中，作为在线客户端的数据结构。

#### Scenario: Player 数据字段
- **WHEN** 创建 Player 记录
- **THEN** SHALL 包含 `logicId: bigint` 字段
- **AND** SHALL 包含 `gatewayNodeId: number` 字段
