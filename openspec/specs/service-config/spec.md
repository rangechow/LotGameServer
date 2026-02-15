### Requirement: 按环境加载配置文件
服务 MUST 在启动时根据 `NODE_ENV` 环境变量加载 `configs/<env>.json` 配置文件。

#### Scenario: 开发环境配置加载
- **WHEN** 服务启动且 `NODE_ENV=development`
- **THEN** SHALL 加载 `configs/dev.json`

#### Scenario: 生产环境配置加载
- **WHEN** 服务启动且 `NODE_ENV=production`
- **THEN** SHALL 加载 `configs/prod.json`

#### Scenario: 默认环境
- **WHEN** 服务启动且 `NODE_ENV` 未设置
- **THEN** SHALL 默认加载 `configs/dev.json`

### Requirement: 配置文件结构
配置文件 MUST 为 JSON 格式，包含各服务的网络和日志配置。每个服务段内嵌 `logLevel` 字段，移除顶层 `logger` 段。

```json
{
  "gateway": {
    "wsPort": 9001,
    "logLevel": "debug"
  },
  "lobby": {
    "tcpHost": "127.0.0.1",
    "tcpPort": 9101,
    "logLevel": "debug"
  },
  "room": {
    "nodeId": 201,
    "serviceType": "room",
    "serviceId": "room-1",
    "internalPort": 9300,
    "gateways": [{ "host": "127.0.0.1", "port": 9100 }],
    "logLevel": "debug"
  },
  "logsvr": {
    "udpPort": 9200,
    "logLevel": "debug",
    "logDir": "logs"
  }
}
```

#### Scenario: Gateway 读取 WebSocket 端口
- **WHEN** Gateway 启动并加载配置
- **THEN** SHALL 从 `gateway.wsPort` 字段获取 WebSocket 监听端口

#### Scenario: Gateway 读取 Lobby 地址
- **WHEN** Gateway 需要连接 Lobby
- **THEN** SHALL 从 `lobby.tcpHost` 和 `lobby.tcpPort` 字段获取 Lobby 的 TCP 地址

#### Scenario: Lobby 读取 TCP 端口
- **WHEN** Lobby 启动并加载配置
- **THEN** SHALL 从 `lobby.tcpPort` 字段获取 TCP 监听端口

#### Scenario: Lobby 读取内部节点配置
- **WHEN** Lobby 启动并需要连接内部服务
- **THEN** SHALL 从 `lobby.internalNodes` 数组获取内部节点列表（nodeType、host、port）

#### Scenario: Room 读取配置
- **WHEN** Room 启动并加载配置
- **THEN** SHALL 从 `room.nodeId` 获取节点 ID
- **AND** SHALL 从 `room.internalPort` 获取内部 TCP 端口
- **AND** SHALL 从 `room.gateways` 获取 Gateway 地址列表
- **AND** SHALL 从 `room.serviceType` 和 `room.serviceId` 获取服务注册信息

#### Scenario: LogSvr 读取 UDP 端口和日志配置
- **WHEN** LogSvr 启动并加载配置
- **THEN** SHALL 从 `logsvr.udpPort` 获取 UDP 监听端口，从 `logsvr.logLevel` 获取日志级别过滤，从 `logsvr.logDir` 获取日志文件目录

#### Scenario: 各服务读取自身日志级别
- **WHEN** 服务启动并加载配置
- **THEN** SHALL 从自己的配置段中读取 `logLevel` 字段作为 Logger 客户端预过滤级别

### Requirement: 配置文件缺失时报错退出
服务 MUST 在配置文件不存在时输出错误信息并退出进程。

#### Scenario: 配置文件不存在
- **WHEN** 服务启动但对应的配置文件不存在
- **THEN** SHALL 捕获 `ConfigError` 异常，输出错误信息并以非零退出码退出

### Requirement: 提供开发环境默认配置
项目 MUST 包含 `configs/dev.json` 作为开发环境默认配置。

#### Scenario: 开箱即用
- **WHEN** 开发者克隆仓库后首次启动服务
- **THEN** SHALL 能直接使用 `configs/dev.json` 中的默认配置启动，无需额外创建配置文件
