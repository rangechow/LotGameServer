## ADDED Requirements

### Requirement: SessionState 枚举

Gateway SHALL 定义 `SessionState` 枚举，包含以下状态：

| 状态 | 含义 |
|------|------|
| New | 新连接，尚未鉴权 |
| Authenticated | 已鉴权，可发送登录请求 |
| LoggedIn | 已登录，可发送所有业务消息 |
| Disconnecting | 准备断开，等待客户端断开或超时 |
| Disconnected | 已断开 |

#### Scenario: 新连接默认状态
- **WHEN** 新客户端 WebSocket 连接建立
- **THEN** session state SHALL 为 `Authenticated`（开发期跳过鉴权，直接标记已鉴权）

### Requirement: ClientSession 扩展

`ClientSession` SHALL 新增以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| state | SessionState | 会话状态 |
| uid | bigint（可选） | 登录成功后的玩家 UID |

#### Scenario: 登录成功更新会话
- **WHEN** Gateway 收到 NOTIFY_LOGIN_SUCCESS(logicId, uid)
- **THEN** 对应 session 的 state SHALL 更新为 `LoggedIn`
- **AND** session.uid SHALL 设置为通知中的 uid

### Requirement: UplinkRouter 会话状态检查

UplinkRouter 在转发消息前 SHALL 检查客户端会话状态：

- LOGIN_REQ (0x01100006) 需要 state >= Authenticated
- 其他客户端-服务端消息需要 state >= LoggedIn
- 不满足条件的消息 SHALL 被丢弃并记录警告日志

#### Scenario: 已鉴权连接发送登录请求
- **WHEN** state=Authenticated 的客户端发送 LOGIN_REQ
- **THEN** 消息 SHALL 正常转发到后端服务

#### Scenario: 未登录连接发送业务消息
- **WHEN** state=Authenticated 的客户端发送非 LOGIN_REQ 的业务消息
- **THEN** 消息 SHALL 被丢弃
- **AND** SHALL 记录警告日志

#### Scenario: 已登录连接发送业务消息
- **WHEN** state=LoggedIn 的客户端发送任意业务消息
- **THEN** 消息 SHALL 正常转发到后端服务

### Requirement: NOTIFY_LOGIN_SUCCESS handler

Gateway SHALL 注册 NOTIFY_LOGIN_SUCCESS (0x00000030) 的内部消息 handler。

- 解码 NotifyLoginSuccess 获取 logicId 和 uid
- 查找对应的 ClientSession
- 更新 state 为 LoggedIn，设置 uid

#### Scenario: 处理登录成功通知
- **WHEN** Gateway 收到 NOTIFY_LOGIN_SUCCESS { logicId: 1, uid: 10001 }
- **THEN** logicId=1 的 session state SHALL 变为 LoggedIn
- **AND** session.uid SHALL 为 10001

#### Scenario: logicId 不存在
- **WHEN** Gateway 收到 NOTIFY_LOGIN_SUCCESS 但 logicId 对应的 session 不存在
- **THEN** SHALL 记录警告日志并忽略

### Requirement: NOTIFY_LOGOUT handler

Gateway SHALL 注册 NOTIFY_LOGOUT (0x00000031) 的内部消息 handler。

- 解码 NotifyLogout 获取 logicId
- 查找对应的 ClientSession
- 更新 state 为 Disconnecting
- 启动 10 秒定时器，超时后主动关闭 WebSocket 连接

#### Scenario: 处理登出通知
- **WHEN** Gateway 收到 NOTIFY_LOGOUT { logicId: 1 }
- **THEN** logicId=1 的 session state SHALL 变为 Disconnecting
- **AND** SHALL 启动 10 秒断开定时器

#### Scenario: 10 秒超时强制断开
- **WHEN** session 进入 Disconnecting 状态后 10 秒内客户端未断开
- **THEN** Gateway SHALL 主动关闭该 WebSocket 连接

#### Scenario: 客户端主动断开取消定时器
- **WHEN** session 处于 Disconnecting 状态时客户端主动断开
- **THEN** SHALL 取消断开定时器并正常清理
