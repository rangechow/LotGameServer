## MODIFIED Requirements

### Requirement: 固定 38 字节 Header 编解码
协议模块 MUST 提供 44 字节固定长度 Header 的编码和解码功能。Header 版本升级为 2，`msgType` 扩展为 uint32（4 字节），新增 `srcId`（uint16）和 `destId`（uint16）字段。

布局（44 字节，大端序）：

| Offset | Size | Type   | Field   |
|--------|------|--------|---------|
| 0      | 2    | uint16 | magic   |
| 2      | 1    | uint8  | version |
| 3      | 1    | uint8  | flags   |
| 4      | 4    | uint32 | msgType |
| 8      | 4    | uint32 | msgId   |
| 12     | 4    | uint32 | bodyLen |
| 16     | 2    | uint16 | srcId   |
| 18     | 2    | uint16 | destId  |
| 20     | 8    | uint64 | logicId |
| 28     | 8    | uint64 | traceId |
| 36     | 8    | uint64 | spanId  |

#### Scenario: 编码 Header
- **WHEN** 调用 `encodeHeader(header)` 传入 Header 对象
- **THEN** SHALL 返回 44 字节的 Buffer，各字段按大端序写入正确偏移，version 固定写入 2

#### Scenario: 解码 Header
- **WHEN** 调用 `decodeHeader(buffer)` 传入至少 44 字节的 Buffer
- **THEN** SHALL 返回 Header 对象，包含 srcId 和 destId 字段，各字段从正确偏移按大端序读取

### Requirement: 帧编解码（Header + Payload）
协议模块 MUST 提供完整帧的编码和 TCP 流式解码功能，处理粘包/拆包。

#### Scenario: 编码完整帧
- **WHEN** 调用 `encodeFrame(header, payload)`
- **THEN** SHALL 返回 44 字节 header + payload 拼接的 Buffer

#### Scenario: 流式解码
- **WHEN** TCP 流持续输入数据
- **THEN** SHALL 缓冲数据直到积累完整帧（44 + bodyLen），然后回调输出 header 和 payload

#### Scenario: 处理粘包
- **WHEN** 一次 TCP 数据包含多个完整帧
- **THEN** SHALL 依次解码并回调每个帧

### Requirement: 版本检查
协议模块 MUST 在解码时检查协议版本号，当前支持版本为 2。

#### Scenario: 版本兼容
- **WHEN** header 中 version 字段为 2
- **THEN** SHALL 正常解码

#### Scenario: 版本不兼容
- **WHEN** header 中 version 字段不为 2（包括旧版本 1）
- **THEN** SHALL 触发错误回调

## ADDED Requirements

### Requirement: Header 接口包含 srcId 和 destId
Header 接口 MUST 包含 `srcId`（uint16）和 `destId`（uint16）字段，用于节点间寻址。

#### Scenario: createHeader 默认值
- **WHEN** 调用 `createHeader(partial)` 未指定 srcId 和 destId
- **THEN** SHALL 默认 srcId=0、destId=0

#### Scenario: createHeader 指定值
- **WHEN** 调用 `createHeader(partial)` 指定 srcId 和 destId
- **THEN** SHALL 使用指定的值填充 Header

### Requirement: 系统消息类型扩展
MsgType MUST 新增服务注册相关的系统消息类型。

#### Scenario: SERVICE_REGISTER_REQ 定义
- **WHEN** 引用 `MsgType.SERVICE_REGISTER_REQ`
- **THEN** SHALL 值为 0x0020

#### Scenario: SERVICE_REGISTER_RESP 定义
- **WHEN** 引用 `MsgType.SERVICE_REGISTER_RESP`
- **THEN** SHALL 值为 0x0021

### Requirement: msgType 统一为 uint32
msgType 字段 MUST 为 uint32（4 字节），与客户端 WsMsgCmd 统一。系统消息使用保留段 0x0000-0x00FF。

#### Scenario: 系统消息范围
- **WHEN** msgType 值在 0x0000-0x00FF 范围内
- **THEN** SHALL 视为系统消息（CLIENT_CONNECTED、HEARTBEAT、SERVICE_REGISTER 等）

#### Scenario: 业务消息透传
- **WHEN** msgType 值大于 0x00FF
- **THEN** SHALL 可直接作为 WsMsgCmd 使用，无需额外映射
