## ADDED Requirements

### Requirement: 一致性哈希环基本操作
ConsistentHashRing MUST 提供泛型的一致性哈希环实现，支持节点的添加、移除和查找。

#### Scenario: 创建哈希环
- **WHEN** 调用 `new ConsistentHashRing<T>(options)` 并指定虚拟节点数（默认 150）
- **THEN** SHALL 创建空的哈希环实例

#### Scenario: 添加节点
- **WHEN** 调用 `ring.addNode(key, value)` 传入节点标识和节点值
- **THEN** SHALL 在环上创建指定数量的虚拟节点，均匀分布在哈希空间中

#### Scenario: 移除节点
- **WHEN** 调用 `ring.removeNode(key)` 传入已存在的节点标识
- **THEN** SHALL 移除该节点的所有虚拟节点

#### Scenario: 移除不存在的节点
- **WHEN** 调用 `ring.removeNode(key)` 传入不存在的节点标识
- **THEN** SHALL 不做任何操作，不抛出异常

### Requirement: 一致性哈希查找
ConsistentHashRing MUST 通过哈希 key 在环上查找最近的节点。

#### Scenario: 正常查找
- **WHEN** 调用 `ring.getNode(hashKey)` 且环上有节点
- **THEN** SHALL 返回顺时针方向最近的节点值

#### Scenario: 空环查找
- **WHEN** 调用 `ring.getNode(hashKey)` 但环上无节点
- **THEN** SHALL 返回 undefined

#### Scenario: 单节点查找
- **WHEN** 环上只有一个节点，调用 `ring.getNode(hashKey)`
- **THEN** SHALL 无论 hashKey 为何值，始终返回该唯一节点

### Requirement: 会话亲和性
ConsistentHashRing MUST 保证相同的 hashKey 在节点集合不变时始终路由到同一节点。

#### Scenario: 相同 key 路由一致
- **WHEN** 多次以相同 hashKey 调用 `ring.getNode(hashKey)`，且期间未增删节点
- **THEN** SHALL 每次返回相同的节点

#### Scenario: 新增节点后最小迁移
- **WHEN** 环上已有 N 个节点，新增 1 个节点后，对一批 hashKey 重新查找
- **THEN** SHALL 仅约 1/(N+1) 比例的 hashKey 路由到新节点，其余不变

#### Scenario: 移除节点后最小迁移
- **WHEN** 环上已有 N 个节点，移除 1 个节点后，对一批 hashKey 重新查找
- **THEN** SHALL 仅被移除节点承载的 hashKey 迁移到相邻节点，其余不变

### Requirement: 哈希函数
ConsistentHashRing MUST 使用 FNV-1a 32 位作为哈希函数。

#### Scenario: 哈希计算
- **WHEN** 对字符串 key 计算哈希值
- **THEN** SHALL 使用 FNV-1a 32 位算法，返回 uint32 范围的值

### Requirement: 节点数量查询
ConsistentHashRing MUST 提供查询当前物理节点数量的能力。

#### Scenario: 查询节点数
- **WHEN** 调用 `ring.size`
- **THEN** SHALL 返回当前环上的物理节点数量（不含虚拟节点）
