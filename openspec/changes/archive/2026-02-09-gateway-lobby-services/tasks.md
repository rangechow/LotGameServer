## 1. 公共模块：TCP 帧编解码器

- [x] 1.1 创建 `packages/tcp-codec/` 目录结构和 `tsconfig.json`（继承根配置）
- [x] 1.2 实现帧编码器（`encode`）：接收 text payload，输出 4 字节 Big-Endian 长度前缀 + UTF-8 payload 的 Buffer
- [x] 1.3 实现帧解码器（`FrameDecoder` 类）：处理 TCP 流的粘包/拆包，支持 data 事件回调逐帧输出
- [x] 1.4 实现 16MB 最大帧长度校验，超限断开连接并记录错误日志
- [x] 1.5 定义服务间消息类型接口（`ServiceMessage`：connId、type、data），提供 JSON 序列化/反序列化方法

## 2. 服务配置模块

- [x] 2.1 创建 `configs/dev.json` 默认开发配置（gateway.wsPort: 8080, lobby.tcpHost: 127.0.0.1, lobby.tcpPort: 9001）
- [x] 2.2 在 `utils/` 中实现配置加载函数（`loadConfig`）：根据 `NODE_ENV` 加载对应配置文件，未设置时默认加载 dev.json，文件不存在时报错退出

## 3. Gateway 接入服务

- [x] 3.1 创建 `services/gateway/` 目录结构和 `tsconfig.json`
- [x] 3.2 安装 `ws` 依赖，添加 `@types/ws` 类型定义
- [x] 3.3 实现 WebSocket 服务器：监听配置的 `wsPort`，客户端连接时分配 UUID 作为 connId
- [x] 3.4 实现客户端连接映射管理（`Map<string, WebSocket>`），连接建立时注册，断开时移除
- [x] 3.5 实现到 Lobby 的 TCP 客户端连接，使用 `tcp-codec` 进行帧编解码
- [x] 3.6 实现 TCP 断线自动重连（指数退避：初始 1s，最大 30s）
- [x] 3.7 实现消息转发：客户端 WS 消息 → 封装为 request 类型 → TCP 发送给 Lobby
- [x] 3.8 实现反向转发：Lobby TCP 消息（response/push）→ 根据 connId 找到 WS 连接 → 发送给客户端
- [x] 3.9 实现连接事件通知：客户端连接/断开时向 Lobby 发送 system 类型消息
- [x] 3.10 实现 connId 不存在时丢弃消息并记录警告日志

## 4. Lobby 大厅服务

- [x] 4.1 创建 `services/lobby/` 目录结构和 `tsconfig.json`
- [x] 4.2 实现 TCP 服务器：监听配置的 `tcpPort`，接受 Gateway 连接，使用 `tcp-codec` 进行帧编解码
- [x] 4.3 实现消息分发器：根据 `type` 字段（request/system/其他）分发到对应处理函数
- [x] 4.4 实现在线客户端管理（`Set<string>`）：system connected 加入，disconnected 移除并清理状态
- [x] 4.5 实现响应发送：业务处理完后封装为 response 类型消息通过 TCP 回传
- [x] 4.6 实现主动推送和广播：提供 `pushTo(connId, data)` 和 `broadcast(data)` 方法
- [x] 4.7 实现示例业务处理器：收到 request 后回显（echo）消息，验证完整链路

## 5. 集成验证

- [x] 5.1 在根 `package.json` 中添加启动脚本（`start:gateway`、`start:lobby`）
- [x] 5.2 启动 Lobby 和 Gateway，用 WebSocket 客户端测试完整链路：连接 → 发送消息 → 收到回显响应
