### Requirement: Protobuf 消息定义
项目 MUST 提供 `.proto` 文件定义内部服务间的消息结构。

#### Scenario: 系统消息定义
- **WHEN** 需要表示客户端连接/断开事件
- **THEN** SHALL 在 proto 文件中定义 `ClientEvent` 消息

#### Scenario: 业务请求响应定义
- **WHEN** 需要表示文本请求和响应
- **THEN** SHALL 在 proto 文件中定义 `TextRequest` 和 `TextResponse` 消息

#### Scenario: 内部服务间请求定义
- **WHEN** 需要表示服务间内部 RPC 请求
- **THEN** SHALL 在 proto 文件中定义对应的 Request/Response 消息
- **AND** SHALL 包含 `GetRandomValueRequest`（空消息）和 `GetRandomValueResponse { int32 value = 1; }`

### Requirement: SystemMsgType 使用 buildCmdBase 计算
SystemMsgType 中的所有 cmd 值 MUST 通过 `buildCmdBase(ServiceId, ProtocolType)` 计算基值，再加上序列号偏移。

#### Scenario: Room 内部协议 cmd 值
- **WHEN** 检查 `SystemMsgType.GET_RANDOM_VALUE_REQ`
- **THEN** SHALL 等于 `buildCmdBase(ServiceId.ROOM, ProtocolType.INTERNAL) + 0x0000`（即 `0x02000000`）
- **WHEN** 检查 `SystemMsgType.GET_RANDOM_VALUE_RESP`
- **THEN** SHALL 等于 `buildCmdBase(ServiceId.ROOM, ProtocolType.INTERNAL) + 0x0001`（即 `0x02000001`）

### Requirement: Protobuf 编解码集成
协议模块 MUST 使用 protobufjs 加载 `.proto` 文件并提供消息编解码。

#### Scenario: 编码 protobuf 消息
- **WHEN** 调用编码函数传入消息对象和消息类型名
- **THEN** SHALL 返回 protobuf 二进制 Buffer

#### Scenario: 解码 protobuf 消息
- **WHEN** 调用解码函数传入 Buffer 和消息类型名
- **THEN** SHALL 返回解析后的消息对象
