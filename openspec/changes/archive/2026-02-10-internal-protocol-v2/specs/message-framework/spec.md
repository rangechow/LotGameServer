## ADDED Requirements

### Requirement: Handler 注册和自动分发
消息框架 MUST 提供 Dispatcher，支持按 msgType 注册 handler 并自动分发收到的消息。

#### Scenario: 注册 handler
- **WHEN** 调用 `dispatcher.register(msgType, handler)`
- **THEN** SHALL 将 handler 绑定到该 msgType

#### Scenario: 自动分发
- **WHEN** 收到一个完整帧
- **THEN** SHALL 根据 header.msgType 查找已注册的 handler 并调用

#### Scenario: 未注册的消息类型
- **WHEN** 收到 msgType 没有注册 handler 的消息
- **THEN** SHALL 记录警告日志并丢弃

### Requirement: Request-Response 关联
消息框架 MUST 支持 Promise 式的 request-response 模式，通过 msgId 关联。

#### Scenario: 发送请求并等待响应
- **WHEN** 调用 `requester.request(msgType, payload, logicId)`
- **THEN** SHALL 分配自增 msgId，发送请求帧，返回 Promise

#### Scenario: 收到响应匹配 msgId
- **WHEN** 收到帧的 msgId 与某个待处理请求匹配
- **THEN** SHALL resolve 对应的 Promise，返回 header 和 payload

#### Scenario: 请求超时
- **WHEN** 请求在超时时间内未收到响应
- **THEN** SHALL reject 对应的 Promise 并清理资源

### Requirement: HandlerContext 提供回复和推送能力
消息框架 MUST 在调用 handler 时提供 HandlerContext，包含回复和推送方法。

#### Scenario: handler 回复请求
- **WHEN** handler 调用 `ctx.reply(msgType, payload)`
- **THEN** SHALL 发送响应帧，自动填充原始请求的 msgId 和 logicId

#### Scenario: handler 主动推送
- **WHEN** handler 调用 `ctx.push(logicId, msgType, payload)`
- **THEN** SHALL 发送推送帧到指定 logicId，msgId 为 0

### Requirement: 插件化 Handler 模块
消息框架 MUST 支持通过模块化的 handler 类进行注册。

#### Scenario: 定义 handler 模块
- **WHEN** 创建实现 MessageHandler 接口的类（包含 msgType 和 handle 方法）
- **THEN** SHALL 能通过 `dispatcher.register(handler.msgType, handler.handle)` 注册

#### Scenario: 批量注册 handler
- **WHEN** 调用 `dispatcher.registerAll(handlers)` 传入 handler 数组
- **THEN** SHALL 遍历注册所有 handler
