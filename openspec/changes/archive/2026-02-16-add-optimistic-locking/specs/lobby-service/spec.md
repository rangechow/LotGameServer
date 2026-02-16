## MODIFIED Requirements

### Requirement: ClientManager 管理在线客户端

ClientManager SHALL 作为服务级单例 system，封装在线客户端管理和消息推送逻辑：

- 维护 logicId → Player 的映射
- 处理客户端上线/下线事件
- 提供推送和广播能力（通过 GatewayManager 发送）
- 数据库持久化操作 SHALL 使用乐观锁（CAS）保证并发安全

#### Scenario: 客户端上线

- **WHEN** 调用 `addClient(logicId, gatewayNodeId)`
- **THEN** SHALL 从数据库加载玩家数据（包括 version）
- **AND** SHALL 创建 Player 记录并加入在线映射

#### Scenario: 客户端下线

- **WHEN** 调用 `removeClient(logicId)`
- **THEN** SHALL 从在线映射中移除该客户端

#### Scenario: 推送消息到指定客户端

- **WHEN** 调用 `pushTo(logicId, msgType, payload)`
- **THEN** SHALL 查找客户端所在的 Gateway
- **AND** SHALL 通过 GatewayManager 获取对应 TcpClient 发送消息

#### Scenario: 广播消息

- **WHEN** 调用 `broadcast(msgType, payload)`
- **THEN** SHALL 对所有在线客户端调用 pushTo

#### Scenario: 清理所有状态

- **WHEN** 调用 `clear()`
- **THEN** SHALL 清空所有在线客户端数据

#### Scenario: 持久化使用 casUpsert

- **WHEN** `upsertPlayer` 或 `setPlayerOffline` 写入数据库
- **THEN** SHALL 使用 `casUpsert` 替代无条件 `INSERT ... ON CONFLICT DO UPDATE`
- **AND** SHALL 传入 Player 当前持有的 version

#### Scenario: CAS 写入版本冲突

- **WHEN** `casUpsert` 返回 `{ success: false }`（版本冲突）
- **THEN** SHALL 记录 warn 级别日志，包含 logicId 和冲突信息

### Requirement: Player 数据模型

Player SHALL 定义在 `models/player.ts` 中，作为在线客户端的数据结构。

#### Scenario: Player 数据字段

- **WHEN** 创建 Player 记录
- **THEN** SHALL 包含 `logicId: bigint` 字段
- **AND** SHALL 包含 `gatewayNodeId: number` 字段
- **AND** SHALL 包含可选的 `version: number` 字段（运行时携带，不序列化到 protobuf）

#### Scenario: loadPlayer 返回 version

- **WHEN** 从数据库加载 Player
- **THEN** SHALL 同时读取 `version` 列的值
- **AND** SHALL 将 version 设置到 Player 实例的 `version` 字段

#### Scenario: version 不参与 protobuf 序列化

- **WHEN** 调用 `player.toBytes()`
- **THEN** version 字段 SHALL 不被包含在序列化结果中
- **AND** `Player.fromBytes()` 反序列化后 version SHALL 为 undefined
