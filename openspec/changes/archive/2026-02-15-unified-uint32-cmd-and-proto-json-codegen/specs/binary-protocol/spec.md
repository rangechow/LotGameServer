# binary-protocol Specification (Delta)

## MODIFIED Requirements

### Requirement: MsgType 合并自 SystemMsgType + WsMsgCmd

`MsgType` SHALL 由本地 `SystemMsgType`（服务端专有系统消息）和从 `@rangechow/game-protocol` 导入的 `WsMsgCmd`（客户端-服务端共享消息）展开合并而成。

`SystemMsgType` SHALL 包含：
| 键 | 值 |
|---|---|
| CLIENT_CONNECTED | 0x00000001 |
| CLIENT_DISCONNECTED | 0x00000002 |
| HEARTBEAT | 0x00000010 |
| SERVICE_REGISTER_REQ | 0x00000020 |
| SERVICE_REGISTER_RESP | 0x00000021 |

`SystemMsgType` SHALL 作为独立导出供仅需系统消息的场景使用。

#### Scenario: MsgType 包含两类消息
- **WHEN** 访问 `MsgType.CLIENT_CONNECTED`
- **THEN** SHALL 为 `0x00000001`
- **WHEN** 访问 `MsgType.CLICK_COORDINATE_REQ`
- **THEN** SHALL 为 `0x01100000`（来自 WsMsgCmd uint32 编码）

### Requirement: getMessageNameFromMsgType 使用 game-shared 映射

`getMessageNameFromMsgType` SHALL 优先查找本地 `systemMsgTypeToName`（系统消息），然后查找从 game-shared 导入的 `msgCmdToMessageName`（客户端消息）。

#### Scenario: 解析客户端消息
- **WHEN** `getMessageNameFromMsgType(0x01100000)` is called
- **THEN** SHALL 返回 `'ClickCoordinateRequest'`

#### Scenario: 解析系统消息
- **WHEN** `getMessageNameFromMsgType(0x00000001)` is called
- **THEN** SHALL 返回 `'ClientConnected'`
