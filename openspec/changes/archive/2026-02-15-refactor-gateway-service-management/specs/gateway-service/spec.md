## MODIFIED Requirements

### Requirement: Gateway 退出时断开 TCP 客户端
Gateway MUST 在退出钩子中关闭内部 TCP Server，断开所有已连接的后端服务。

#### Scenario: 关闭内部 TCP Server
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 调用内部 TcpServer 的 stop() 方法，断开所有后端服务连接

## ADDED Requirements

### Requirement: Gateway 内部 TCP Server
Gateway MUST 启动一个内部 TCP Server，监听 `internalPort`，接受后端服务的连接。

#### Scenario: 启动内部 TCP Server
- **WHEN** Gateway 服务启动
- **THEN** SHALL 在配置的 `internalPort` 上启动 TcpServer 监听后端服务连接

#### Scenario: 后端服务连接
- **WHEN** 后端服务通过 TCP 连接到 internalPort
- **THEN** SHALL 接受连接，启动注册超时定时器（10 秒），等待注册请求

### Requirement: Gateway 处理服务注册
Gateway MUST 处理后端服务的 SERVICE_REGISTER_REQ 消息，校验后更新 ServiceRegistry。

#### Scenario: 注册成功
- **WHEN** 收到合法的 SERVICE_REGISTER_REQ（serviceId 唯一、cmds 无冲突）
- **THEN** SHALL 更新 ServiceRegistry，返回 SERVICE_REGISTER_RESP（code=0），Header 中 srcId 为 Gateway 的 nodeId

#### Scenario: 注册失败 — ID 冲突
- **WHEN** 收到 SERVICE_REGISTER_REQ 但 serviceId 已被注册
- **THEN** SHALL 返回 SERVICE_REGISTER_RESP（code=1），不更新注册表

#### Scenario: 注册失败 — cmd 冲突
- **WHEN** 收到 SERVICE_REGISTER_REQ 但某 cmd 已被不同 serviceType 占用
- **THEN** SHALL 返回 SERVICE_REGISTER_RESP（code=2），message 中说明冲突详情

### Requirement: Gateway 动态消息路由
Gateway MUST 根据 CmdRouteTable 和 ServicePool 动态路由客户端请求到后端服务，不再硬编码消息转发。

#### Scenario: 上行路由 — 正常转发
- **WHEN** 客户端发送 WsMsgCmd 请求到 Gateway
- **THEN** SHALL 查 CmdRouteTable 得到 serviceType，查 ServicePool 得到哈希环，以 logicId 为 key 选择实例，填充 Header（srcId=gateway.nodeId, destId=instance.nodeId, msgType=cmd），通过该实例的 TCP 连接转发

#### Scenario: 上行路由 — cmd 未注册
- **WHEN** 客户端发送的 WsMsgCmd 在 CmdRouteTable 中不存在
- **THEN** SHALL 丢弃该消息并记录警告日志

#### Scenario: 上行路由 — serviceType 无在线实例
- **WHEN** cmd 对应的 serviceType 在 ServicePool 中无在线实例
- **THEN** SHALL 丢弃该消息并记录错误日志

#### Scenario: 下行路由 — 后端回包转发到客户端
- **WHEN** 内部 TcpServer 收到后端服务的回包帧
- **THEN** SHALL 校验 destId 为自身 nodeId，根据 logicId 查找客户端连接，以 msgType 作为 WsMsgCmd 发送给客户端

#### Scenario: 下行路由 — logicId 不存在
- **WHEN** 后端回包的 logicId 在 Gateway 的连接映射中不存在
- **THEN** SHALL 丢弃该回包并记录警告日志

#### Scenario: 下行路由 — destId 不匹配
- **WHEN** 后端回包的 destId 不等于 Gateway 自身的 nodeId
- **THEN** SHALL 丢弃该回包并记录警告日志

### Requirement: Gateway 广播客户端连接/断开事件
Gateway MUST 在客户端连接或断开时，向所有已注册的后端服务实例广播 CLIENT_CONNECTED / CLIENT_DISCONNECTED 通知。

#### Scenario: 客户端连接通知
- **WHEN** 新客户端通过 WebSocket 连接到 Gateway
- **THEN** SHALL 分配 logicId，向所有已注册的后端服务实例发送 CLIENT_CONNECTED 帧（srcId=gateway.nodeId, logicId=分配的值）

#### Scenario: 客户端断开通知
- **WHEN** 客户端 WebSocket 连接断开
- **THEN** SHALL 向所有已注册的后端服务实例发送 CLIENT_DISCONNECTED 帧，清理 logicId 映射

### Requirement: Gateway nodeId 配置
Gateway MUST 从配置中读取自己的 nodeId（uint16），用于内部协议的 srcId 字段。

#### Scenario: 读取 nodeId
- **WHEN** Gateway 启动并加载配置
- **THEN** SHALL 从 `gateway.nodeId` 字段获取 nodeId
