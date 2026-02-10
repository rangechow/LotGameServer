## Why

当前内部协议（4 字节长度 + JSON）存在多个问题：全文本序列化开销大、无消息 ID 无法关联 request-response、无错误码、无协议版本、`data` 是无类型字符串、消息分发靠硬编码 switch。需要设计健壮的二进制协议（header + protobuf payload）和可扩展的消息事件处理框架。

## What Changes

- **BREAKING** 全新二进制帧协议：38 字节固定 header（magic/version/flags/msgType/msgId/bodyLen/logicId/traceId/spanId）+ protobuf payload
- **BREAKING** 替换 `packages/tcp-codec/` 为 `packages/protocol/`，包含帧编解码、protobuf 消息定义、消息事件框架
- 新增消息事件框架：handler 注册到 msgType → 自动分发、request-response 关联（Promise 式）、插件化 handler 模块
- `logicId`（uint64 自增）替代 UUID 字符串的 `connId`
- 协议级 traceId/spanId 替代应用层 AsyncLocalStorage 传播
- 新增 `protobufjs` 依赖，定义 `.proto` 消息文件
- Gateway 和 Lobby 适配新协议和消息框架

## Capabilities

### New Capabilities
- `binary-protocol`: 38 字节固定 header 的二进制帧协议，编解码、magic 校验、版本检查
- `message-framework`: 消息事件处理框架，handler 注册/分发、request-response 关联、插件化 handler 模块
- `proto-messages`: protobuf 消息定义（.proto 文件）和 TypeScript 代码生成

### Modified Capabilities
- `gateway-service`: 使用新协议和消息框架，logicId 替代 connId，协议级 trace
- `lobby-service`: 使用新协议和消息框架，插件化 handler 替代 switch 分发
- `tcp-frame-protocol`: 被新的 `binary-protocol` 替代，标记废弃

## Impact

- **新增代码**: `packages/protocol/` — 帧编解码、消息框架、proto 定义
- **删除代码**: `packages/tcp-codec/` — 旧 JSON 帧协议
- **修改代码**: Gateway、Lobby 全面适配新协议
- **修改脚本**: test-client.ts 适配
- **新增依赖**: `protobufjs`
- **配置无变更**: 网络端口和日志配置不变
