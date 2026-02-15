## MODIFIED Requirements

### Requirement: Lobby 退出时关闭 TCP Server
Lobby MUST 在退出钩子中断开所有到 Gateway 的 TcpClient 连接。

#### Scenario: 优雅断开 Gateway 连接
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用所有 Gateway TcpClient 的 `disconnect()` 方法断开连接并阻止自动重连

#### Scenario: 清理在线客户端状态
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 清空在线客户端集合

## ADDED Requirements

### Requirement: Lobby 作为 TcpClient 连接 Gateway
Lobby MUST 作为 TcpClient 主动连接配置中指定的所有 Gateway 实例，不再作为 TcpServer 监听端口。

#### Scenario: 启动时连接所有 Gateway
- **WHEN** Lobby 服务启动
- **THEN** SHALL 为 `gateways` 列表中的每个地址创建 TcpClient 并发起连接

#### Scenario: 断线自动重连
- **WHEN** 到某个 Gateway 的 TCP 连接断开
- **THEN** SHALL 通过 TcpClient 的自动重连机制恢复连接，重连成功后重新发送注册请求

### Requirement: Lobby 启动时注册到 Gateway
Lobby MUST 在每个 Gateway 连接建立后发送 SERVICE_REGISTER_REQ，上报自身的 serviceType、serviceId 和能处理的 cmds 列表。

#### Scenario: 连接后发送注册请求
- **WHEN** 到 Gateway 的 TCP 连接建立成功
- **THEN** SHALL 立即发送 SERVICE_REGISTER_REQ，srcId 填自身 nodeId，Body 包含 serviceType、serviceId、cmds

#### Scenario: 注册成功处理
- **WHEN** 收到 SERVICE_REGISTER_RESP（code=0）
- **THEN** SHALL 从响应的 Header srcId 获取 Gateway 的 nodeId，建立 gatewayNodeId → tcpConnection 映射

#### Scenario: 注册失败处理
- **WHEN** 收到 SERVICE_REGISTER_RESP（code≠0）
- **THEN** SHALL 记录错误日志，断开连接（TcpClient 将自动重连并重试注册）

### Requirement: Lobby 维护 Gateway 连接映射
Lobby MUST 维护 gatewayNodeId → TcpClient 连接映射，用于定向回包。

#### Scenario: 根据 destId 选择连接回包
- **WHEN** Lobby 需要向客户端回包
- **THEN** SHALL 根据请求 Header 中的 srcId（即 Gateway 的 nodeId）查找对应的 TcpClient 连接，将回包发送到正确的 Gateway

#### Scenario: 目标 Gateway 连接不可用
- **WHEN** 回包时目标 Gateway 的 TcpClient 连接不可用
- **THEN** SHALL 丢弃该回包并记录警告日志

### Requirement: Lobby 回包时正确填充 srcId/destId
Lobby MUST 在回包 Header 中正确设置 srcId 和 destId。

#### Scenario: 回包 Header 填充
- **WHEN** Lobby 处理完请求准备回包
- **THEN** SHALL 设置 srcId=自身 nodeId，destId=原请求的 srcId（Gateway 的 nodeId），保持 logicId 不变

### Requirement: Lobby nodeId 和服务身份配置
Lobby MUST 从配置中读取自身的 nodeId、serviceType、serviceId。

#### Scenario: 读取服务身份
- **WHEN** Lobby 启动并加载配置
- **THEN** SHALL 从配置中获取 `nodeId`、`serviceType`、`serviceId` 字段
