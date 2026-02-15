# lobby-service Specification (Delta)

## MODIFIED Requirements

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
