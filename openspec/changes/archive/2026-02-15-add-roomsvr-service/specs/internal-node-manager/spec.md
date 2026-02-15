### Requirement: InternalNodeManager 管理内部 TCP 连接

InternalNodeManager SHALL 作为通用公共包（`packages/internal-node/`），管理服务间内部 TCP 连接。

#### Scenario: 构造时创建连接和 requester
- **WHEN** InternalNodeManager 构造时传入 `InternalNodeConfig[]`
- **THEN** SHALL 为每个配置项创建一个 TcpClient 实例
- **AND** SHALL 为每个 TcpClient 创建对应的 MessageRequester

#### Scenario: 注册 response handler
- **WHEN** 构造时传入 `responseMsgTypes` 数组
- **THEN** SHALL 在每个 TcpClient 上为每个 responseMsgType 注册 handler
- **AND** handler SHALL 将收到的响应分发给对应的 MessageRequester

#### Scenario: 连接所有内部节点
- **WHEN** 调用 `connectAll()`
- **THEN** SHALL 调用每个 TcpClient 的 `connect()` 方法

#### Scenario: 获取 requester
- **WHEN** 调用 `getRequester(nodeType)`
- **THEN** SHALL 返回对应 nodeType 的 MessageRequester
- **AND** 若 nodeType 不存在 SHALL 抛出错误

#### Scenario: 断开所有连接
- **WHEN** 调用 `disconnectAll()`
- **THEN** SHALL 调用每个 TcpClient 的 `disconnect()` 方法

### Requirement: InternalNodeConfig 接口

InternalNodeConfig SHALL 包含以下字段：

| 字段 | 类型 | 含义 |
|------|------|------|
| nodeType | string | 节点类型标识（如 "room"） |
| host | string | 目标 TCP 地址 |
| port | number | 目标 TCP 端口 |
