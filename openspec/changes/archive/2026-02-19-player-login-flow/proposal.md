## Why

当前 Gateway 对客户端连接没有状态管理，所有消息直接按命令码路由到后端服务。Lobby 也没有登录、心跳、登出的处理逻辑。需要实现完整的玩家登录生命周期：Gateway 会话状态机 + Lobby 登录/心跳/登出 handler + 数据库加载/创建玩家。

## What Changes

- **Gateway 会话状态机**: 新增 `SessionState`（New → Authenticated → LoggedIn → Disconnecting → Disconnected），新连接自动鉴权（开发期跳过），只有已鉴权的连接才能转发消息到后端，收到 lobby 的 NOTIFY_LOGIN_SUCCESS 后标记为已登陆
- **Gateway 内部消息处理**: 新增 NOTIFY_LOGIN_SUCCESS 和 NOTIFY_LOGOUT handler，更新会话状态
- **UplinkRouter 状态检查**: 转发消息前检查会话是否已鉴权（登录请求）或已登陆（其他业务请求）
- **Lobby 登录 handler**: 接收 LoginRequest，通过 UID 从数据库加载玩家（不存在则创建），发送 NOTIFY_LOGIN_SUCCESS 到 gateway，回复 LoginResponse
- **Lobby 心跳 handler**: 接收 HeartbeatRequest，更新玩家最后心跳时间，回复 HeartbeatResponse（含服务器时间）
- **Lobby 登出 handler**: 接收 LogoutRequest 或心跳超时，执行登出逻辑，发送 NOTIFY_LOGOUT 到 gateway，回复 LogoutResponse
- **Lobby 心跳超时检测**: 定时检查所有在线玩家，90 秒无心跳则触发登出
- **Player 模型扩展**: 新增 uid 字段，新增按 uid 查找方法，数据库 players 表新增 uid 列和索引
- **数据库 schema 更新**: players 表新增 uid (bigint) 列

## Capabilities

### New Capabilities
- `gateway-session-state`: Gateway 会话状态机和状态检查，控制消息转发权限
- `login-handler`: Lobby 登录请求处理，加载/创建玩家，通知 Gateway
- `heartbeat-handler`: Lobby 心跳处理和超时检测
- `logout-handler`: Lobby 登出处理（主动登出和心跳超时登出）

### Modified Capabilities
- `gateway-service`: UplinkRouter 需检查会话状态，Gateway 需处理 NOTIFY_LOGIN_SUCCESS/NOTIFY_LOGOUT 内部消息
- `lobby-service`: 新增 login/heartbeat/logout handler 注册，ClientManager 需支持 uid 查找

## Impact

- **services/gateway**: client-session 模型重构、uplink-router 增加状态检查、新增内部消息 handler
- **services/lobby**: 新增 3 个 handler 文件、client-manager 扩展、service-context 扩展
- **packages/database**: players schema 新增 uid 列
- **models/player**: 扩展 uid 字段、新增按 uid 加载方法
- 依赖 game-shared 的 `player-login-protocol` change（新协议消息和命令码）
