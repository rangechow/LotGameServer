## MODIFIED Requirements

### Requirement: 配置文件结构
配置文件 MUST 为 JSON 格式，包含各服务的网络配置。

```json
{
  "gateway": {
    "wsPort": 9001
  },
  "lobby": {
    "tcpHost": "127.0.0.1",
    "tcpPort": 9101
  },
  "logsvr": {
    "udpPort": 9200,
    "logLevel": "debug",
    "logDir": "logs"
  },
  "logger": {
    "logLevel": "debug"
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

#### Scenario: LogSvr 读取 UDP 端口和日志配置
- **WHEN** LogSvr 启动并加载配置
- **THEN** SHALL 从 `logsvr.udpPort` 获取 UDP 监听端口，从 `logsvr.logLevel` 获取日志级别过滤，从 `logsvr.logDir` 获取日志文件目录

#### Scenario: Logger 客户端读取日志级别
- **WHEN** 服务初始化 Logger 客户端
- **THEN** SHALL 从 `logger.logLevel` 获取客户端预过滤日志级别，从 `logsvr.udpPort` 获取 logsvr 的 UDP 端口
