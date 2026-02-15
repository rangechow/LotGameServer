### Requirement: 固定 38 字节 Header 编解码
协议模块 MUST 提供 38 字节固定长度 Header 的编码和解码功能。

#### Scenario: 编码 Header
- **WHEN** 调用 `encodeHeader(header)` 传入 Header 对象
- **THEN** SHALL 返回 38 字节的 Buffer，各字段按大端序写入正确偏移

#### Scenario: 解码 Header
- **WHEN** 调用 `decodeHeader(buffer)` 传入 38 字节 Buffer
- **THEN** SHALL 返回 Header 对象，各字段从正确偏移按大端序读取

### Requirement: Magic Number 校验
协议模块 MUST 在解码时校验 magic number，不匹配时报错。

#### Scenario: magic 校验通过
- **WHEN** 收到帧的前 2 字节为 `0xEB17`
- **THEN** SHALL 正常解码

#### Scenario: magic 校验失败
- **WHEN** 收到帧的前 2 字节不是 `0xEB17`
- **THEN** SHALL 触发错误回调，丢弃该帧

### Requirement: 帧编解码（Header + Payload）
协议模块 MUST 提供完整帧的编码和 TCP 流式解码功能，处理粘包/拆包。

#### Scenario: 编码完整帧
- **WHEN** 调用 `encodeFrame(header, payload)`
- **THEN** SHALL 返回 38 字节 header + payload 拼接的 Buffer

#### Scenario: 流式解码
- **WHEN** TCP 流持续输入数据
- **THEN** SHALL 缓冲数据直到积累完整帧（38 + bodyLen），然后回调输出 header 和 payload

#### Scenario: 处理粘包
- **WHEN** 一次 TCP 数据包含多个完整帧
- **THEN** SHALL 依次解码并回调每个帧

### Requirement: 版本检查
协议模块 MUST 在解码时检查协议版本号。

#### Scenario: 版本兼容
- **WHEN** header 中 version 字段为支持的版本
- **THEN** SHALL 正常解码

#### Scenario: 版本不兼容
- **WHEN** header 中 version 字段为不支持的版本
- **THEN** SHALL 触发错误回调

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
