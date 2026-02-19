## 1. 数据库 Schema

- [x] 1.1 在 `packages/database/src/schema/players.ts` 中新增 uid 列（bigint, unique index）
- [x] 1.2 使用 drizzle-kit 生成数据库迁移脚本
- [x] 1.3 运行迁移验证

## 2. Player 模型扩展

- [x] 2.1 在 `services/lobby/src/models/player.ts` 中新增 uid 访问器（透传 protobuf 字段）
- [x] 2.2 新增 `lastHeartbeatTime` 临时字段（不持久化）
- [x] 2.3 新增 `Player.loadByUid(database, uid)` 静态方法

## 3. Gateway 会话状态机

- [x] 3.1 定义 `SessionState` 枚举（New/Authenticated/LoggedIn/Disconnecting/Disconnected）
- [x] 3.2 重构 `ClientSession` 接口，新增 state、uid、disconnectTimer 字段
- [x] 3.3 修改 `ClientConnection`：连接时创建完整 ClientSession（state=Authenticated），断开时清理定时器
- [x] 3.4 ClientConnection 新增 `getSession(logicId)`、`updateSessionState(logicId, state)` 方法

## 4. Gateway UplinkRouter 状态检查

- [x] 4.1 在 `UplinkRouter.handleUplinkMessage` 中新增会话状态检查：LOGIN_REQ 需要 >= Authenticated，其他业务消息需要 >= LoggedIn

## 5. Gateway 内部消息 Handler

- [x] 5.1 新增 `handlers/notify-login.handler.ts`：处理 NOTIFY_LOGIN_SUCCESS，更新 session state 为 LoggedIn 并设置 uid
- [x] 5.2 新增 `handlers/notify-logout.handler.ts`：处理 NOTIFY_LOGOUT，更新 session state 为 Disconnecting，启动 10 秒断开定时器
- [x] 5.3 在 `handlers/index.ts` 的 createAllHandlers 中注册两个新 handler

## 6. Lobby service-context 扩展

- [x] 6.1 在 `systems/service-context.ts` 中新增导出 clientManager 和 database 引用

## 7. Lobby Login Handler

- [x] 7.1 新增 `handlers/login.handler.ts`：解码 LoginRequest，通过 uid 加载/创建玩家，发送 NOTIFY_LOGIN_SUCCESS，回复 LoginResponse
- [x] 7.2 在 `handlers/index.ts` 中注册 LOGIN_REQ → loginHandler

## 8. Lobby Heartbeat Handler

- [x] 8.1 新增 `handlers/heartbeat.handler.ts`：更新 lastHeartbeatTime，回复 HeartbeatResponse
- [x] 8.2 在 `handlers/index.ts` 中注册 HEARTBEAT_REQ → heartbeatHandler

## 9. Lobby Logout Handler

- [x] 9.1 新增 `handlers/logout.handler.ts`：执行登出逻辑，发送 NOTIFY_LOGOUT，回复 LogoutResponse
- [x] 9.2 在 `handlers/index.ts` 中注册 LOGOUT_REQ → logoutHandler

## 10. ClientManager 扩展

- [x] 10.1 新增 `performLogout(logicId)` 方法（移除玩家 + 发送 NOTIFY_LOGOUT）
- [x] 10.2 新增心跳超时扫描定时器（10 秒间隔，90 秒超时阈值）
- [x] 10.3 修改 `addClient` 方法，初始化 lastHeartbeatTime
- [x] 10.4 在 lifecycle shutdown 中停止心跳扫描定时器
