# message-framework Specification (Delta)

## NEW Requirements

### Requirement: cmd → Schema 自动注册表

消息框架 MUST 提供 `cmd-schema-registry` 模块，在模块加载时自动建立所有 cmd (number) 到 protobuf-es DescMessage 的映射。

#### Scenario: 客户端-服务端消息自动注册
- **WHEN** 模块加载
- **THEN** SHALL 从 game-shared 的 `msgCmdToMessageName` + `msgSchemaMap` 批量注册所有客户端-服务端消息的 cmd → Schema

#### Scenario: 服务端内部消息自动注册
- **WHEN** 模块加载
- **THEN** SHALL 遍历 MsgType 所有 key，通过 `cmdKeyToMessageName(key)` 转换为 messageName
- **AND** SHALL 在本地 Schema 模块中查找 `{messageName}Schema`
- **AND** SHALL 注册到 Map（已注册的跳过）

#### Scenario: 无 Schema 的控制消息自动跳过
- **WHEN** MsgType key 为 `HEARTBEAT`、`CLIENT_CONNECTED` 等不以 `_REQ`/`_RESP`/`_NOTIFICATION`/`_EVENT` 结尾的消息
- **THEN** SHALL 自动跳过，不注册到 Map

#### Scenario: 通过 cmd 获取 Schema
- **WHEN** 调用 `getSchemaByCmd(cmd)`
- **THEN** SHALL 返回对应的 DescMessage
- **WHEN** cmd 没有注册 Schema
- **THEN** SHALL 抛出错误 `No schema registered for cmd=0x...`

### Requirement: cmdKeyToMessageName 命名转换

消息框架 MUST 导出 `cmdKeyToMessageName(key)` 函数，实现 MsgType UPPER_SNAKE key 到 PascalCase protobuf message name 的确定性转换。

转换规则：
| 后缀 | 替换 |
|------|------|
| `_REQ` | `Request` |
| `_RESP` | `Response` |
| `_NOTIFICATION` | `Notification` |
| `_EVENT` | `Event` |

然后 UPPER_SNAKE → PascalCase。

#### Scenario: 标准转换
- **WHEN** `cmdKeyToMessageName('MULTIPLY_REQ')`
- **THEN** SHALL 返回 `'MultiplyRequest'`

#### Scenario: 多段转换
- **WHEN** `cmdKeyToMessageName('GET_RANDOM_VALUE_RESP')`
- **THEN** SHALL 返回 `'GetRandomValueResponse'`

#### Scenario: 无匹配后缀
- **WHEN** `cmdKeyToMessageName('HEARTBEAT')`
- **THEN** SHALL 返回 `null`

## MODIFIED Requirements

### Requirement: HandlerContext 提供 protobuf 便捷回复和推送

HandlerContext MUST 在原有 `reply` 和 `push` 基础上，新增 `replyProto` 和 `pushProto` 方法。

#### Scenario: handler 通过 replyProto 回复
- **WHEN** handler 调用 `ctx.replyProto(msgType, message)`
- **THEN** SHALL 通过 `getSchemaByCmd(msgType)` 查找 Schema
- **AND** SHALL 使用 `create(schema, message)` + `toBinary` 编码为 Buffer
- **AND** SHALL 调用 `ctx.reply(msgType, payload)` 发送

#### Scenario: handler 通过 pushProto 推送
- **WHEN** handler 调用 `ctx.pushProto(logicId, msgType, message)`
- **THEN** SHALL 通过 `getSchemaByCmd(msgType)` 查找 Schema
- **AND** SHALL 使用 `create(schema, message)` + `toBinary` 编码为 Buffer
- **AND** SHALL 调用 `ctx.push(logicId, msgType, payload)` 发送

### Requirement: MessageRequester 提供 protobuf 便捷请求

MessageRequester MUST 新增 `requestProto` 方法，自动编码请求和解码响应。

#### Scenario: 发送 protobuf 请求并自动解码响应
- **WHEN** 调用 `requester.requestProto(reqCmd, reqMessage, logicId)`
- **THEN** SHALL 通过 `getSchemaByCmd(reqCmd)` 获取 reqSchema
- **AND** SHALL 使用 `create(reqSchema, reqMessage)` + `toBinary` 编码请求
- **AND** SHALL 调用 `this.request(reqCmd, payload, logicId, ...)` 发送
- **AND** SHALL 通过 `getSchemaByCmd(reqCmd + 1)` 获取 respSchema（约定 resp = req + 1）
- **AND** SHALL 使用 `fromBinary(respSchema, resp.payload)` 解码响应
- **AND** SHALL 返回 `{ header, message }`

#### Scenario: 向后兼容
- **WHEN** 使用原有 `reply`、`push`、`request` API
- **THEN** SHALL 行为不变，不受影响
