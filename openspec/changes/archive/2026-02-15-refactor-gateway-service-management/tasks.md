## 1. 内部协议 Header 重构（binary-protocol）

- [x] 1.1 修改 `Header` 接口：version 改为 2，`msgType` 从 `number`(uint16) 改为 `number`(uint32)，新增 `srcId: number`(uint16) 和 `destId: number`(uint16)
- [x] 1.2 更新 `HEADER_SIZE` 常量从 38 改为 44，`VERSION` 从 1 改为 2
- [x] 1.3 重写 `encodeHeader`：按新的 44 字节布局写入各字段（msgType 用 writeUInt32BE，新增 srcId/destId 在 offset 16/18）
- [x] 1.4 重写 `decodeHeader`：按新的 44 字节布局读取各字段，version 校验改为 2
- [x] 1.5 更新 `createHeader` 辅助函数：默认 srcId=0, destId=0
- [x] 1.6 新增 `MsgType.SERVICE_REGISTER_REQ = 0x0020` 和 `MsgType.SERVICE_REGISTER_RESP = 0x0021`
- [x] 1.7 更新 Header 编解码单元测试，覆盖 44 字节编解码、srcId/destId 字段、version=2 校验

## 2. 一致性哈希模块（consistent-hash-lb）

- [x] 2.1 创建 `packages/consistent-hash/` 目录结构（src/index.ts、tsconfig.json）
- [x] 2.2 实现 FNV-1a 32 位哈希函数
- [x] 2.3 实现 `ConsistentHashRing<T>` 类：构造函数（可配置虚拟节点数，默认 150）、`addNode(key, value)`、`removeNode(key)`、`getNode(hashKey)`、`size` getter
- [x] 2.4 编写一致性哈希单元测试：基本增删查、空环查找、单节点查找、会话亲和性、新增/移除节点后最小迁移验证

## 3. 消息框架适配（message-framework）

- [x] 3.1 修改 `createHandlerContext` 中 `reply` 方法：自动设置 srcId=原请求 destId，destId=原请求 srcId
- [x] 3.2 修改 `createHandlerContext` 中 `push` 方法：同样交换 srcId/destId
- [x] 3.3 更新 HandlerContext 相关单元测试

## 4. 网络模块适配（network-module）

- [x] 4.1 TcpServer 中的 FrameDecoder 适配新的 44 字节 Header（依赖 HEADER_SIZE 常量，确认自动生效）
- [x] 4.2 TcpClient 中的 FrameDecoder 适配新的 44 字节 Header（同上）
- [x] 4.3 验证 TcpServer/TcpClient 的 sendFrame、dispatch 正常工作于 44 字节 Header

## 5. 注册协议 Protobuf 定义

- [x] 5.1 在 proto 目录下新增 `service-internal/messages.proto`，定义 `ServiceRegisterRequest` 和 `ServiceRegisterResponse` 消息
- [x] 5.2 在 protocol 包中注册新 proto 文件的编解码支持（encodeProto/decodeProto 能处理新消息）

## 6. 服务注册表（service-registry）

- [x] 6.1 创建 `ServiceRegistry` 类：内部数据结构 — 实例映射（serviceId → ServiceInstance）、CmdRouteTable（cmd → serviceType）、ServicePool（serviceType → ConsistentHashRing）
- [x] 6.2 实现 `register(peerId, request)` 方法：校验 serviceId 唯一性和 cmd 跨 serviceType 冲突，注册成功后更新 CmdRouteTable 和 ServicePool
- [x] 6.3 实现 `unregister(peerId)` 方法：从注册表移除实例，更新 CmdRouteTable（若 serviceType 无实例则移除对应 cmd）和 ServicePool
- [x] 6.4 实现 `getServiceType(cmd)` 查询方法
- [x] 6.5 实现 `getServicePool(serviceType)` 查询方法
- [x] 6.6 实现 `isRegistered(peerId)` 查询方法
- [x] 6.7 实现 `getAllPeerIds()` 方法，用于广播场景
- [x] 6.8 编写 ServiceRegistry 单元测试：注册/注销、ID 冲突、cmd 冲突、路由表构建、ServicePool 增删

## 7. 配置结构调整（service-config）

- [x] 7.1 修改 Gateway 的 configSchema：新增 `nodeId`(uint16) 和 `internalPort`(端口号)，移除 `lobby` 段
- [x] 7.2 修改 Lobby 的 configSchema：移除 `tcpPort`/`tcpHost`，新增 `nodeId`、`serviceType`、`serviceId`、`gateways`(数组 `{host, port}`)
- [x] 7.3 更新 `configs/dev.json` 为新结构

## 8. Gateway 服务重构（gateway-service）

- [x] 8.1 新增内部 TcpServer，监听 `config.gateway.internalPort`
- [x] 8.2 移除 `lobbyClient`（TcpClient）及其所有硬编码 handler（TEXT_RESPONSE、CLICK_COORDINATE_RESPONSE 等）
- [x] 8.3 实例化 ServiceRegistry，集成到 Gateway 主流程
- [x] 8.4 实现注册超时机制：TcpServer onConnect 时启动 10 秒定时器，注册成功后取消
- [x] 8.5 实现 SERVICE_REGISTER_REQ handler：校验 → 注册到 ServiceRegistry → 回复 SERVICE_REGISTER_RESP（srcId=自身 nodeId）
- [x] 8.6 实现上行消息统一路由：NetworkServerModule 收到任意 WsMsgCmd → 查 CmdRouteTable → ServicePool 一致性哈希选实例 → 填充 Header（srcId/destId/msgType）→ 转发
- [x] 8.7 实现下行消息统一转发：内部 TcpServer 收到后端回包 → 校验 destId → 根据 logicId 查客户端连接 → 以 msgType 作为 WsMsgCmd 发回客户端
- [x] 8.8 实现客户端连接/断开广播：连接/断开时向所有已注册实例发送 CLIENT_CONNECTED / CLIENT_DISCONNECTED
- [x] 8.9 更新 Lifecycle 退出钩子：关闭内部 TcpServer 替代断开 lobbyClient

## 9. Lobby 服务重构（lobby-service）

- [x] 9.1 移除 TcpServer，改为为每个 Gateway 地址创建 TcpClient
- [x] 9.2 实现连接成功后自动发送 SERVICE_REGISTER_REQ（serviceType、serviceId、cmds 从配置读取）
- [x] 9.3 实现 SERVICE_REGISTER_RESP handler：成功时建立 gatewayNodeId → TcpClient 连接映射
- [x] 9.4 重构回包逻辑：HandlerContext reply/push 时根据请求 Header 的 srcId 选择正确的 Gateway 连接发送
- [x] 9.5 实现断线重连后自动重新注册
- [x] 9.6 更新 Lifecycle 退出钩子：断开所有 Gateway TcpClient 连接

## 10. 集成测试与验证

- [x] 10.1 更新启动脚本适配新配置结构
- [x] 10.2 端到端验证：启动 Gateway + Lobby → Lobby 自动注册 → 客户端发消息 → 路由到 Lobby → 回包到客户端
- [x] 10.3 验证多 Lobby 实例场景：启动 2 个 Lobby 实例，验证一致性哈希分配和会话亲和性
- [x] 10.4 验证服务断线恢复：Lobby 断开后重连并重新注册，消息路由恢复正常
