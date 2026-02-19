## ADDED Requirements

### Requirement: heartbeat handler 注册

Lobby 的 `createAllHandlers()` SHALL 包含 HEARTBEAT_REQ → heartbeatHandler 的映射。

#### Scenario: handler 注册
- **WHEN** 调用 `createAllHandlers()`
- **THEN** 返回的 HandlerDef 数组 SHALL 包含 `{ cmd: MsgType.HEARTBEAT_REQ, handler: heartbeatHandler }`

### Requirement: 心跳处理

heartbeatHandler SHALL 更新玩家的最后心跳时间，并回复 HeartbeatResponse 含当前服务器时间。

#### Scenario: 正常心跳
- **WHEN** 收到已登录玩家的 HeartbeatRequest
- **THEN** SHALL 更新该玩家的 lastHeartbeatTime 为 Date.now()
- **AND** SHALL 回复 HeartbeatResponse { serverTime: Date.now() }

#### Scenario: 未登录玩家心跳
- **WHEN** 收到未在 ClientManager 中注册的 logicId 的 HeartbeatRequest
- **THEN** SHALL 记录警告日志并忽略（不回复）

### Requirement: 心跳超时检测

ClientManager SHALL 启动定时扫描，检查所有在线玩家的心跳超时情况。

- 扫描间隔 SHALL 为 10 秒
- 超时阈值 SHALL 为 90 秒（3 倍心跳间隔）
- 超时玩家 SHALL 触发登出流程

#### Scenario: 心跳超时触发登出
- **WHEN** 某玩家的 lastHeartbeatTime 距当前时间超过 90 秒
- **THEN** SHALL 触发该玩家的登出流程（与主动登出相同）

#### Scenario: 正常心跳不超时
- **WHEN** 某玩家的 lastHeartbeatTime 距当前时间不超过 90 秒
- **THEN** SHALL 不触发任何操作

### Requirement: Player lastHeartbeatTime 字段

Player 类 SHALL 新增 `lastHeartbeatTime` 临时字段（number 类型，不持久化到数据库）。

#### Scenario: 登录时初始化
- **WHEN** 玩家登录成功
- **THEN** lastHeartbeatTime SHALL 初始化为 Date.now()

#### Scenario: 心跳更新
- **WHEN** 收到心跳
- **THEN** lastHeartbeatTime SHALL 更新为 Date.now()
