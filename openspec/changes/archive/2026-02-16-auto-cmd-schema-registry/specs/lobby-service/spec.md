# lobby-service Specification (Delta)

## MODIFIED Requirements

### Requirement: Multiply handler 使用 replyProto/requestProto

Multiply handler SHALL 使用 `ctx.replyProto` 和 `requester.requestProto` 替代手动 protobuf 编解码。

#### Scenario: Multiply handler 从 Room 获取随机值
- **WHEN** 收到 `MULTIPLY_REQ` 消息
- **THEN** SHALL 通过 `fromBinary(MultiplyRequestSchema, payload)` 解码入参
- **AND** SHALL 通过 `internalNodeManager.getRequester('room').requestProto(SystemMsgType.GET_RANDOM_VALUE_REQ, {}, 0n)` 发送内部请求
- **AND** SHALL 从 `resp.message.value` 获取已自动解码的随机值
- **AND** SHALL 通过 `ctx.replyProto(MsgType.MULTIPLY_RESP, { result })` 回复

#### Scenario: 获取随机值失败
- **WHEN** 内部请求 `GET_RANDOM_VALUE_REQ` 失败
- **THEN** SHALL 记录错误日志
- **AND** SHALL 通过 `ctx.replyProto(MsgType.MULTIPLY_RESP, { result: 0 })` 回复默认值
