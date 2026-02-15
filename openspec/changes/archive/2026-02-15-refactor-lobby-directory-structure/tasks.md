## 1. Logsvr 服务重构（从简到难）

- [x] 1.1 创建 `services/logsvr/src/systems/log-writer.ts`，实现 LogWriter class：构造函数接收 logDir；维护 WriteStream 池（按 processName-hourStr 键管理）；write(processName, line) 写入文件和 stdout；小时轮转自动关闭旧流创建新流；close() 返回 Promise 关闭所有流
- [x] 1.2 创建 `services/logsvr/src/systems/log-receiver.ts`，实现 LogReceiver class：构造函数接收 udpPort、logLevel、LogWriter 实例；创建 UDP socket 并绑定；接收消息解析 level/processName；按级别过滤；转发到 LogWriter；close() 关闭 socket
- [x] 1.3 重构 `services/logsvr/src/index.ts`：加载配置 → 实例化 LogWriter 和 LogReceiver → 安装 Lifecycle（退出钩子调用 system 清理方法）
- [x] 1.4 验证 logsvr 编译通过并确认层间依赖方向正确

## 2. Lobby 服务重构

- [x] 2.1 创建 `services/lobby/src/models/player.ts`，定义 Player interface（logicId: bigint, gatewayNodeId: number）
- [x] 2.2 创建 `services/lobby/src/systems/gateway-manager.ts`，实现 GatewayManager class：构造函数接收 config 和 logger；createClients() 创建 TcpClient 实例；处理连接回调（发送 SERVICE_REGISTER_REQ）；处理断开回调（清理映射）；处理 SERVICE_REGISTER_RESP；提供 getGatewayClient()、connectAll()、disconnectAll() 方法
- [x] 2.3 创建 `services/lobby/src/systems/client-manager.ts`，实现 ClientManager class：构造函数接收 logger、config 和 GatewayManager；addClient() / removeClient() 管理在线 Player 映射；pushTo() 通过 GatewayManager 推送；broadcast() 广播；clear() 清理
- [x] 2.4 创建 `services/lobby/src/handlers/text.handler.ts`，导出 registerTextHandler 函数，处理 TEXT_REQ → TEXT_RESP
- [x] 2.5 创建 `services/lobby/src/handlers/click.handler.ts`，导出 registerClickHandler 函数，处理 CLICK_COORDINATE_REQ → CLICK_COORDINATE_RESP
- [x] 2.6 创建 `services/lobby/src/handlers/multiply.handler.ts`，导出 registerMultiplyHandler 函数，处理 MULTIPLY_REQ → MULTIPLY_RESP
- [x] 2.7 创建 `services/lobby/src/handlers/index.ts`，导出 registerAllHandlers 统一注册函数，定义 HandlerDeps 类型
- [x] 2.8 重构 `services/lobby/src/index.ts`：加载配置 → 实例化 GatewayManager 和 ClientManager → 为每个 TcpClient 调用 registerAllHandlers → connectAll → 安装 Lifecycle
- [x] 2.9 验证 lobby 编译通过并确认层间依赖方向正确

## 3. Gateway 服务重构

- [x] 3.1 创建 `services/gateway/src/models/client-session.ts`，定义 ClientSession interface（connectionId: string, logicId: bigint）
- [x] 3.2 创建 `services/gateway/src/systems/client-connection.ts`，实现 ClientConnection class：logicId 分配；connectionId ↔ logicId 双向映射；连接/断开事件处理；广播客户端生命周期事件；提供查询方法
- [x] 3.3 创建 `services/gateway/src/systems/uplink-router.ts`，实现 UplinkRouter class：监听 WS transport message 事件；解码 WS frame；通过 ServiceRegistry + 一致性哈希路由到后端；封装内部 TCP frame 发送
- [x] 3.4 创建 `services/gateway/src/systems/downlink-router.ts`，实现 DownlinkRouter class：为已注册 cmd 注册内部 TCP handler；验证 destId；通过 ClientConnection 查找客户端；编码 WS frame 发送
- [x] 3.5 创建 `services/gateway/src/handlers/service-register.handler.ts`，导出注册函数，处理 SERVICE_REGISTER_REQ：解包请求、调用 ServiceRegistry 注册、管理注册超时、通知 DownlinkRouter、回复 SERVICE_REGISTER_RESP
- [x] 3.6 重构 `services/gateway/src/index.ts`：加载配置 → 初始化协议 → 创建 TcpServer / NetworkServerModule → 实例化各 system → 注册 handler → 启动服务 → 安装 Lifecycle
- [x] 3.7 验证 gateway 编译通过并确认层间依赖方向正确

## 4. 全局验证

- [x] 4.1 全项目编译通过（tsc --noEmit）
- [x] 4.2 确认三个服务均遵循 service-directory-structure 规范：index.ts 不含业务逻辑，层间无反向依赖
