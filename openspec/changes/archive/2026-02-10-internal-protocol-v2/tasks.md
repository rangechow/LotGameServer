## 1. 基础设施

- [ ] 1.1 安装 protobufjs 依赖
- [ ] 1.2 创建 `packages/protocol/` 目录结构

## 2. 协议层

- [ ] 2.1 创建 `packages/protocol/src/types.ts`：Header 接口、MsgType 常量、MAGIC/VERSION 常量
- [ ] 2.2 创建 `packages/protocol/src/header.ts`：38 字节 Header 编解码（encodeHeader/decodeHeader）
- [ ] 2.3 创建 `packages/protocol/src/frame.ts`：帧编解码器（FrameEncoder/FrameDecoder），处理 TCP 粘包拆包

## 3. Protobuf 消息

- [ ] 3.1 创建 `packages/protocol/proto/messages.proto`：定义 ClientEvent、TextRequest、TextResponse 消息
- [ ] 3.2 创建 `packages/protocol/src/proto.ts`：protobufjs 加载和编解码封装

## 4. 消息框架

- [ ] 4.1 创建 `packages/protocol/src/handler.ts`：MessageHandler 接口、HandlerContext
- [ ] 4.2 创建 `packages/protocol/src/dispatcher.ts`：MessageDispatcher（handler 注册 + 自动分发）
- [ ] 4.3 创建 `packages/protocol/src/requester.ts`：MessageRequester（request-response 关联、超时）
- [ ] 4.4 创建 `packages/protocol/src/index.ts`：公共导出

## 5. 服务适配

- [ ] 5.1 重写 `services/gateway/src/index.ts`：使用新协议、logicId 分配、Dispatcher
- [ ] 5.2 重写 `services/lobby/src/index.ts`：使用新协议、插件化 handler
- [ ] 5.3 更新 `scripts/test-client.ts`：适配新协议（Gateway 对外 WS 不变，验证 hello→world）

## 6. 清理

- [ ] 6.1 删除 `packages/tcp-codec/` 旧协议模块

## 7. 验证

- [ ] 7.1 TypeScript 编译通过，部署并运行测试客户端验证端到端
