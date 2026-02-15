### Requirement: Room 服务双端口架构

Room 服务 SHALL 同时运行两个网络端口：
1. **TcpServer 内部端口**：暴露内部协议，仅供其他后端服务直连调用
2. **GatewayManager 客户端端口**：连接 Gateway 并注册，声明可处理的客户端协议 cmd

客户端 cmd 列表 SHALL 通过 `extractClientCmds()` 从 handler 定义中自动提取。

#### Scenario: 启动 TcpServer 内部端口
- **WHEN** Room 服务启动
- **THEN** SHALL 创建 TcpServer 监听配置的 `internalPort`
- **AND** SHALL 通过 `createAllHandlers()` 和遍历注册的方式注册内部协议 handler

#### Scenario: 启动 GatewayManager 客户端端口
- **WHEN** Room 服务启动
- **THEN** SHALL 创建 GatewayManager 连接所有配置的 Gateway
- **AND** SHALL 调用 `extractClientCmds(handlers)` 获取客户端 cmd 列表传入 GatewayManager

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

Room 服务 MUST 在 TcpServer 上处理 `GET_RANDOM_VALUE_REQ`，返回当前随机值。handler SHALL 导出为纯函数，通过 service-context 获取 randomValueSystem 依赖。cmd 与 handler 的映射 SHALL 在 `handlers/index.ts` 的 `createAllHandlers()` 中完成。

#### Scenario: 处理 GET_RANDOM_VALUE_REQ
- **WHEN** 收到 `GET_RANDOM_VALUE_REQ` 消息
- **THEN** SHALL 通过 service-context 获取 RandomValueSystem 的当前值
- **AND** SHALL 回复 `GET_RANDOM_VALUE_RESP`，包含 `value` 字段

#### Scenario: handler 注册方式
- **WHEN** Room 服务启动
- **THEN** SHALL 调用 `createAllHandlers()` 获取 HandlerDef 数组
- **AND** SHALL 遍历数组对 internalServer 调用 `server.register(h.cmd, h.handler)`

### Requirement: Room 集成生命周期管理

Room MUST 在启动时创建 Lifecycle 实例并注册退出钩子。

#### Scenario: 优雅关闭
- **WHEN** 优雅退出流程触发
- **THEN** SHALL 停止 RandomValueSystem 定时器
- **AND** SHALL 关闭 TcpServer
- **AND** SHALL 断开 GatewayManager 所有连接

### Requirement: Room service-context 定义

Room SHALL 在 `systems/service-context.ts` 中定义服务上下文，导出 logger 和 randomValueSystem 引用。

#### Scenario: service-context 内容
- **WHEN** 检查 room 的 `systems/service-context.ts`
- **THEN** SHALL 导出 `logger: Logger`
- **AND** SHALL 导出 `randomValueSystem: RandomValueSystem`
- **AND** SHALL 导出 `initContext(deps)` 函数

#### Scenario: index.ts 初始化 context
- **WHEN** Room 服务启动
- **THEN** SHALL 在创建 logger 和 randomValueSystem 后调用 `initContext({ logger, randomValueSystem })`
