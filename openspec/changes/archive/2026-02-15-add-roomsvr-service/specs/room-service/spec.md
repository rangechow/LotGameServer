### Requirement: Room 服务双端口架构

Room 服务 SHALL 同时运行两个网络端口：
1. **TcpServer 内部端口**：暴露内部协议，仅供其他后端服务直连调用
2. **GatewayManager 客户端端口**：连接 Gateway 并注册，声明可处理的客户端协议 cmd

#### Scenario: 启动 TcpServer 内部端口
- **WHEN** Room 服务启动
- **THEN** SHALL 创建 TcpServer 监听配置的 `internalPort`
- **AND** SHALL 在 TcpServer 上注册内部协议 handler

#### Scenario: 启动 GatewayManager 客户端端口
- **WHEN** Room 服务启动
- **THEN** SHALL 创建 GatewayManager 连接所有配置的 Gateway
- **AND** SHALL 注册 HANDLED_CMDS（当前为空数组）

### Requirement: RandomValueSystem 定时随机值

Room 服务 MUST 包含 RandomValueSystem，定时生成 1~100 的随机整数。

#### Scenario: 初始化随机值
- **WHEN** RandomValueSystem 构造
- **THEN** SHALL 立即生成一个 1~100 的随机整数作为初始值

#### Scenario: 定时刷新
- **WHEN** 距离上次刷新已过 60 秒
- **THEN** SHALL 生成新的 1~100 随机整数
- **AND** SHALL 记录日志

#### Scenario: 获取当前值
- **WHEN** 调用 `getValue()`
- **THEN** SHALL 返回当前随机值

### Requirement: GET_RANDOM_VALUE 内部协议

Room 服务 MUST 在 TcpServer 上处理 `GET_RANDOM_VALUE_REQ`，返回当前随机值。

#### Scenario: 处理 GET_RANDOM_VALUE_REQ
- **WHEN** 收到 `GET_RANDOM_VALUE_REQ` 消息
- **THEN** SHALL 从 RandomValueSystem 获取当前值
- **AND** SHALL 回复 `GET_RANDOM_VALUE_RESP`，包含 `value` 字段

### Requirement: Room 集成生命周期管理

Room MUST 在启动时创建 Lifecycle 实例并注册退出钩子。

#### Scenario: 优雅关闭
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 停止 RandomValueSystem 定时器
- **AND** SHALL 关闭 TcpServer
- **AND** SHALL 断开 GatewayManager 所有连接
