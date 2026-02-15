## MODIFIED Requirements

### Requirement: 配置文件结构
配置文件 MUST 为 JSON 格式，包含各服务的网络和日志配置。Gateway 段新增 `nodeId` 和 `internalPort`，移除 `lobby` 段中的 Gateway 连接信息。Lobby 段改为 TcpClient 模式，包含 `gateways` 地址列表和服务身份信息。

```json
{
  "gateway": {
    "nodeId": 1,
    "wsPort": 9001,
    "internalPort": 9100,
    "logLevel": "debug"
  },
  "lobby": {
    "nodeId": 101,
    "serviceType": "lobby",
    "serviceId": "lobby-1",
    "gateways": [
      { "host": "127.0.0.1", "port": 9100 }
    ],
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

#### Scenario: Gateway 读取内部端口和 nodeId
- **WHEN** Gateway 启动并加载配置
- **THEN** SHALL 从 `gateway.internalPort` 获取内部 TCP Server 监听端口，从 `gateway.nodeId` 获取节点标识

#### Scenario: Lobby 读取 Gateway 地址列表
- **WHEN** Lobby 启动并加载配置
- **THEN** SHALL 从 `lobby.gateways` 数组获取所有 Gateway 的 host 和 port

#### Scenario: Lobby 读取服务身份
- **WHEN** Lobby 启动并加载配置
- **THEN** SHALL 从 `lobby.nodeId`、`lobby.serviceType`、`lobby.serviceId` 获取自身身份信息

#### Scenario: LogSvr 读取 UDP 端口和日志配置
- **WHEN** LogSvr 启动并加载配置
- **THEN** SHALL 从 `logsvr.udpPort` 获取 UDP 监听端口，从 `logsvr.logLevel` 获取日志级别过滤，从 `logsvr.logDir` 获取日志文件目录

#### Scenario: 各服务读取自身日志级别
- **WHEN** 服务启动并加载配置
- **THEN** SHALL 从自己的配置段中读取 `logLevel` 字段作为 Logger 客户端预过滤级别

## REMOVED Requirements

### Requirement: Gateway 读取 Lobby 地址
**Reason**: Gateway 不再主动连接 Lobby，连接方向反转为后端服务主动连接 Gateway
**Migration**: Gateway 改为监听 `internalPort`，后端服务通过 `gateways` 配置连接 Gateway

### Requirement: Lobby 读取 TCP 端口
**Reason**: Lobby 不再作为 TcpServer 监听端口，改为 TcpClient 主动连接 Gateway
**Migration**: Lobby 改为从 `lobby.gateways` 配置中读取 Gateway 地址列表
