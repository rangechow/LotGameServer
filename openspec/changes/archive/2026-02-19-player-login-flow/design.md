## Context

Gateway 当前架构：
- `ClientConnection` 管理 connectionId ↔ logicId 双向映射
- `UplinkRouter` 拦截客户端 WS 消息，根据 ServiceId 路由到后端服务
- `DownlinkRouter` 将后端服务回复转发回客户端
- 内部通信通过 `TcpServer`，handler 在 `createAllHandlers()` 中注册
- `ClientSession` 接口目前只有 connectionId 和 logicId

Lobby 当前架构：
- `ClientManager` 维护 logicId → Player 映射，处理 CLIENT_CONNECTED/CLIENT_DISCONNECTED
- `Player` 模型包装 protobuf PlayerData，支持 CAS 乐观锁持久化
- handler 通过 `createAllHandlers()` 注册，使用 `HandlerContext.replyProto()` 回复
- 通过 `GatewayManager` 向 gateway 发送消息

数据库：
- `players` 表以 logicId (bigint) 为主键，data (bytea) 存 protobuf 序列化数据
- 使用 CAS 乐观锁（casUpsert/casUpdate）

## Goals / Non-Goals

**Goals:**
- Gateway 实现会话状态机，控制消息转发权限
- Lobby 实现登录/心跳/登出完整生命周期
- 支持通过 UID 加载/创建玩家数据
- 心跳 30 秒间隔，90 秒超时自动登出

**Non-Goals:**
- 不实现真实鉴权逻辑（开发期自动标记已鉴权）
- 不实现断线重连
- 不修改现有业务 handler（click/multiply/text）

## Decisions

### Decision 1: Gateway 会话状态机

在 `ClientSession` 中新增 `state` 字段：

```typescript
enum SessionState {
  New = 'new',
  Authenticated = 'authenticated',
  LoggedIn = 'logged_in',
  Disconnecting = 'disconnecting',
  Disconnected = 'disconnected',
}

interface ClientSession {
  connectionId: string;
  logicId: bigint;
  state: SessionState;
  uid?: bigint;           // 登录成功后设置
  disconnectTimer?: NodeJS.Timeout; // 登出倒计时
}
```

状态转换：
- New → Authenticated: 连接建立后自动（开发期跳过鉴权）
- Authenticated → LoggedIn: 收到 NOTIFY_LOGIN_SUCCESS
- LoggedIn → Disconnecting: 收到 NOTIFY_LOGOUT
- Disconnecting → Disconnected: 10 秒超时或客户端主动断开
- 任何状态 → Disconnected: 客户端断开连接

**理由**: 会话状态集中在 ClientConnection 中管理，UplinkRouter 只需要查询状态来决定是否转发。

### Decision 2: UplinkRouter 状态检查策略

```
LoginRequest  → 需要 state >= Authenticated
其他业务消息  → 需要 state >= LoggedIn
```

- LOGIN_REQ 的 msgCmd (0x01100006) 需要特殊处理：只要已鉴权就可以转发
- 其他客户端-服务端消息需要已登陆才能转发
- 系统内部消息不受此限制

**理由**: 登录请求本身不应要求已登陆，但需要已完成鉴权。

### Decision 3: Gateway 处理内部通知消息

在 Gateway 的 `createAllHandlers()` 中注册 NOTIFY_LOGIN_SUCCESS 和 NOTIFY_LOGOUT handler：

- NOTIFY_LOGIN_SUCCESS: 解码 NotifyLoginSuccess，更新 session.state = LoggedIn，设置 session.uid
- NOTIFY_LOGOUT: 解码 NotifyLogout，更新 session.state = Disconnecting，启动 10 秒断开定时器

**理由**: 与现有 SERVICE_REGISTER_REQ handler 模式一致，保持 handler 独立文件的风格。

### Decision 4: Lobby 登录流程

```
收到 LoginRequest
  → 从 payload 解码 uid
  → 通过 uid 从数据库查找玩家 (Player.loadByUid)
  → 不存在 → 创建新玩家 (Player.create with uid)
  → 设置玩家在线状态 (logicId, gatewayNodeId)
  → 保存到数据库
  → 通过 gatewayManager 向 gateway 发送 NOTIFY_LOGIN_SUCCESS(logicId, uid)
  → 回复 LoginResponse(ret=0, serverTime, player={uid})
```

**理由**: 登录的核心是建立 uid → logicId 的映射。通知 gateway 更新会话状态确保后续业务消息能正常转发。

### Decision 5: 数据库 UID 索引

在 players 表新增 `uid` 列（bigint，unique index），用于按 UID 查找玩家。

Player 模型新增 `loadByUid(database, uid)` 静态方法，通过 uid 列查找。

**理由**: 当前 players 表主键是 logicId（每次连接不同），需要 uid 作为持久身份标识的索引。

### Decision 6: 心跳超时检测

在 lobby 的 `ClientManager` 中新增定时扫描逻辑：

- Player 模型新增 `lastHeartbeatTime` 临时字段（不持久化）
- 登录成功时初始化 lastHeartbeatTime = Date.now()
- 收到 HeartbeatRequest 时更新 lastHeartbeatTime
- ClientManager 启动 10 秒间隔的定时器扫描所有在线玩家
- 发现 lastHeartbeatTime 超过 90 秒的玩家 → 触发登出

**理由**: 扫描间隔 10 秒是检测粒度和性能的折中。超时检测逻辑放在 ClientManager 中，复用已有的在线玩家管理。

### Decision 7: Lobby 向 Gateway 发送内部通知

通过 `GatewayManager.getGatewayClient(gatewayNodeId)` 获取对应的 gateway 连接，发送内部 TCP 消息。

```typescript
// 发送 NOTIFY_LOGIN_SUCCESS
const body = toBinary(NotifyLoginSuccessSchema, { logicId, uid });
gatewayClient.sendFrame(
  createHeader({ msgType: MsgType.NOTIFY_LOGIN_SUCCESS, bodyLen: body.length, srcId: nodeId, destId: gatewayNodeId }),
  Buffer.from(body),
);
```

**理由**: 复用现有的 gateway TCP 连接通道，与 handler 回复走不同路径（handler 回复通过 ctx.replyProto 走 downlink，内部通知直接发到 gateway）。

## Risks / Trade-offs

- **[UID 列迁移]** → 已有 players 表需要 migration 添加 uid 列 → 使用 drizzle-kit 生成迁移脚本
- **[logicId vs uid 主键]** → 当前 players 表主键是 logicId，但 uid 才是持久标识。同一 uid 重新登录会得到新 logicId → 需要在登录时更新 logicId 和 gatewayNodeId
- **[心跳扫描开销]** → 每 10 秒遍历所有在线玩家检查心跳 → 对于开发期体量可忽略，大规模时可改为定时器轮
