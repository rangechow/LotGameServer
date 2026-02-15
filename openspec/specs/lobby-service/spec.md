## ADDED Requirements

### Requirement: Lobby 集成生命周期管理
Lobby MUST 在启动时创建 Lifecycle 实例并注册退出钩子，确保收到退出信号时按序清理资源。

#### Scenario: 启动时安装生命周期管理
- **WHEN** Lobby 服务启动
- **THEN** SHALL 创建 Lifecycle 实例，注册退出钩子，调用 `install()` 安装信号和异常处理

### Requirement: Lobby 退出时关闭 TCP Server
Lobby MUST 在退出钩子中关闭 TCP Server，断开所有 peer 连接。

#### Scenario: 优雅关闭 TCP Server
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用 `server.stop()` 断开所有 peer 连接并关闭 TCP Server

#### Scenario: 清理在线客户端状态
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 清空在线客户端集合

### Requirement: Lobby handler 使用 WsMsgCmd 键名

Lobby service 的 HANDLED_CMDS 和 handler 注册 SHALL 使用从 game-shared 合并后的 WsMsgCmd 键名：

| 旧键名 | 新键名 |
|--------|--------|
| TEXT_REQUEST | TEXT_REQ |
| TEXT_RESPONSE | TEXT_RESP |
| CLICK_COORDINATE_REQUEST | CLICK_COORDINATE_REQ |
| CLICK_COORDINATE_RESPONSE | CLICK_COORDINATE_RESP |
| MULTIPLY_REQUEST | MULTIPLY_REQ |
| MULTIPLY_RESPONSE | MULTIPLY_RESP |

系统消息键名（CLIENT_CONNECTED, CLIENT_DISCONNECTED, SERVICE_REGISTER_REQ, SERVICE_REGISTER_RESP）SHALL 保持不变。

#### Scenario: HANDLED_CMDS 声明
- **WHEN** 检查 HANDLED_CMDS 数组
- **THEN** SHALL 包含 `MsgType.TEXT_REQ`, `MsgType.TEXT_RESP`, `MsgType.CLICK_COORDINATE_REQ`, `MsgType.CLICK_COORDINATE_RESP`, `MsgType.MULTIPLY_REQ`, `MsgType.MULTIPLY_RESP`

#### Scenario: Handler 注册
- **WHEN** `registerHandlers(client)` 被调用
- **THEN** SHALL 在 `MsgType.TEXT_REQ` 上注册 text handler
- **AND** SHALL 在 `MsgType.CLICK_COORDINATE_REQ` 上注册 click coordinate handler
- **AND** SHALL 在 `MsgType.MULTIPLY_REQ` 上注册 multiply handler
- **AND** 各 handler 的 `ctx.reply()` SHALL 使用对应的 `MsgType.XXX_RESP` 键
