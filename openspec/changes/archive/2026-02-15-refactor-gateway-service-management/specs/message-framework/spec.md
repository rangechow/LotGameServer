## MODIFIED Requirements

### Requirement: HandlerContext 提供回复和推送能力
消息框架 MUST 在调用 handler 时提供 HandlerContext，包含回复和推送方法。reply 时 MUST 自动交换 srcId/destId。

#### Scenario: handler 回复请求
- **WHEN** handler 调用 `ctx.reply(msgType, payload)`
- **THEN** SHALL 发送响应帧，自动填充原始请求的 msgId 和 logicId，自动设置 srcId=原请求的 destId，destId=原请求的 srcId

#### Scenario: handler 主动推送
- **WHEN** handler 调用 `ctx.push(logicId, msgType, payload)`
- **THEN** SHALL 发送推送帧到指定 logicId，msgId 为 0，srcId=原请求的 destId，destId=原请求的 srcId
