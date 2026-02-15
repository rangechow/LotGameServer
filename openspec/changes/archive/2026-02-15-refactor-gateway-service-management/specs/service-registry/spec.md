## ADDED Requirements

### Requirement: 服务实例注册
ServiceRegistry MUST 支持后端服务实例的注册，记录 serviceId、serviceType、nodeId、cmds 列表及对应的 TCP 连接。

#### Scenario: 注册新服务实例
- **WHEN** 收到合法的注册请求（serviceId 唯一、cmds 无跨 serviceType 冲突）
- **THEN** SHALL 将该实例加入注册表，更新 CmdRouteTable 和 ServicePool，返回成功

#### Scenario: serviceId 冲突
- **WHEN** 收到注册请求但 serviceId 已被另一个连接注册
- **THEN** SHALL 拒绝注册，返回 code=1（ID 冲突）

#### Scenario: cmd 跨 serviceType 冲突
- **WHEN** 收到注册请求中某个 cmd 已被另一种 serviceType 注册
- **THEN** SHALL 拒绝注册，返回 code=2（参数错误），message 中说明冲突的 cmd 和已占用的 serviceType

#### Scenario: 同 serviceType 不同实例注册相同 cmd
- **WHEN** 同一 serviceType 的多个实例注册相同的 cmd 列表
- **THEN** SHALL 允许注册，CmdRouteTable 中该 cmd 仍指向同一 serviceType

### Requirement: 服务实例注销
ServiceRegistry MUST 在后端服务 TCP 连接断开时自动注销该实例。

#### Scenario: 连接断开自动注销
- **WHEN** 已注册服务实例的 TCP 连接断开
- **THEN** SHALL 从注册表中移除该实例，从 ServicePool 的哈希环中移除该节点，若该 serviceType 无剩余实例则从 ServicePool 中移除该 serviceType

#### Scenario: 注销后路由表更新
- **WHEN** 某 serviceType 的最后一个实例断开
- **THEN** SHALL 从 CmdRouteTable 中移除该 serviceType 关联的所有 cmd

### Requirement: 注册超时
ServiceRegistry MUST 对未完成注册的连接执行超时断开。

#### Scenario: 连接后超时未注册
- **WHEN** 后端服务 TCP 连接建立后 10 秒内未发送 SERVICE_REGISTER_REQ
- **THEN** SHALL 主动断开该连接并记录警告日志

#### Scenario: 注册成功后取消超时
- **WHEN** 后端服务在超时前完成注册
- **THEN** SHALL 取消该连接的超时定时器

### Requirement: CmdRouteTable 动态构建
ServiceRegistry MUST 维护 CmdRouteTable（cmd → serviceType 映射），根据注册/注销事件动态更新。

#### Scenario: 查询 cmd 对应的 serviceType
- **WHEN** 调用 `getServiceType(cmd)` 查询某个 cmd
- **THEN** SHALL 返回该 cmd 对应的 serviceType，未找到则返回 undefined

#### Scenario: 注册时更新路由表
- **WHEN** 新实例注册成功
- **THEN** SHALL 将该实例的所有 cmds 加入 CmdRouteTable，指向其 serviceType

### Requirement: ServicePool 管理
ServiceRegistry MUST 维护 ServicePool（serviceType → ConsistentHashRing），管理每种服务类型的实例池。

#### Scenario: 获取实例池
- **WHEN** 调用 `getServicePool(serviceType)` 查询某个 serviceType
- **THEN** SHALL 返回该 serviceType 的 ConsistentHashRing，未找到则返回 undefined

#### Scenario: 实例加入池
- **WHEN** 新实例注册到某 serviceType
- **THEN** SHALL 将该实例作为节点添加到对应的 ConsistentHashRing

#### Scenario: 实例离开池
- **WHEN** 某实例注销
- **THEN** SHALL 将该实例从对应的 ConsistentHashRing 中移除

### Requirement: 未注册连接拒绝业务消息
ServiceRegistry MUST 确保未完成注册的连接不能发送或接收业务消息。

#### Scenario: 未注册连接发送业务消息
- **WHEN** 未完成注册的连接发送 msgType 不是 SERVICE_REGISTER_REQ 的消息
- **THEN** SHALL 丢弃该消息并记录警告日志
