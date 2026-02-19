## ADDED Requirements

### Requirement: login handler 注册

Lobby 的 `createAllHandlers()` SHALL 包含 LOGIN_REQ → loginHandler 的映射。

#### Scenario: handler 注册
- **WHEN** 调用 `createAllHandlers()`
- **THEN** 返回的 HandlerDef 数组 SHALL 包含 `{ cmd: MsgType.LOGIN_REQ, handler: loginHandler }`

### Requirement: 登录流程 - 加载已有玩家

loginHandler SHALL 通过 UID 从数据库查找玩家。若存在，更新玩家的 logicId 和 gatewayNodeId 为当前连接信息，保存到数据库。

#### Scenario: 已有玩家登录
- **WHEN** 收到 LoginRequest { uid: 10001 } 且数据库中存在 uid=10001 的玩家
- **THEN** SHALL 更新玩家的 logicId 和 gatewayNodeId
- **AND** SHALL 保存到数据库
- **AND** SHALL 向 Gateway 发送 NOTIFY_LOGIN_SUCCESS { logicId, uid: 10001 }
- **AND** SHALL 回复 LoginResponse { ret: 0, serverTime: 当前时间, player: { uid: 10001 } }

### Requirement: 登录流程 - 创建新玩家

loginHandler 在数据库中未找到 uid 对应玩家时，SHALL 创建新玩家记录。

#### Scenario: 新玩家登录
- **WHEN** 收到 LoginRequest { uid: 10001 } 且数据库中不存在 uid=10001 的玩家
- **THEN** SHALL 创建新玩家 Player.create({ logicId, gatewayNodeId, uid: 10001 })
- **AND** SHALL 保存到数据库
- **AND** SHALL 向 Gateway 发送 NOTIFY_LOGIN_SUCCESS { logicId, uid: 10001 }
- **AND** SHALL 回复 LoginResponse { ret: 0, serverTime: 当前时间, player: { uid: 10001 } }

### Requirement: Player 模型按 UID 查找

Player 类 SHALL 提供 `loadByUid(database, uid)` 静态方法，通过数据库 uid 列查找玩家。

#### Scenario: 按 UID 查找已有玩家
- **WHEN** 调用 `Player.loadByUid(database, 10001n)` 且数据库存在该 uid 记录
- **THEN** SHALL 返回对应的 Player 实例

#### Scenario: 按 UID 查找不存在的玩家
- **WHEN** 调用 `Player.loadByUid(database, 99999n)` 且数据库不存在该 uid 记录
- **THEN** SHALL 返回 null

### Requirement: 数据库 players 表 uid 列

players 表 SHALL 新增 `uid` 列（bigint），并创建唯一索引。

#### Scenario: uid 唯一约束
- **WHEN** 尝试插入两条 uid 相同的记录
- **THEN** 数据库 SHALL 拒绝第二条插入
