## Why

项目需要搭建基础的游戏服务端架构：一个对外的接入服务（Gateway）和一个处理业务逻辑的大厅服务（Lobby）。Gateway 通过 WebSocket 接收客户端连接，通过 TCP 将请求转发给 Lobby，Lobby 也可以主动向客户端推送消息。这是整个服务端架构的第一步。

## What Changes

- 新建 `services/gateway/`：接入服务，对外提供 WebSocket 协议，对内通过 TCP 连接 Lobby
- 新建 `services/lobby/`：大厅服务，监听 TCP 端口，处理 Gateway 转发的客户端请求并返回响应
- Gateway 与 Lobby 之间使用单条 TCP 长连接复用，消息中携带客户端标识（connectionId）
- TCP 通讯采用长度前缀帧协议（4 字节长度头 + text payload）
- 业务层协议暂用 text 格式
- 支持双向消息：客户端请求→Lobby 响应，以及 Lobby 主动推送→客户端
- 服务发现采用静态配置（`configs/` 中配置服务地址）

## Capabilities

### New Capabilities

- `gateway-service`: 接入服务，管理客户端 WebSocket 连接，将消息通过 TCP 转发到后端服务，支持反向推送
- `lobby-service`: 大厅服务，监听 TCP 端口接收 Gateway 转发的请求，处理业务逻辑，支持主动推送消息给客户端
- `tcp-frame-protocol`: 服务间 TCP 通讯的帧协议定义（4 字节长度前缀 + text payload），以及消息封装格式（携带 connectionId 等元信息）
- `service-config`: 服务静态配置方案，定义各服务的地址端口等配置项

### Modified Capabilities

（无）

## Impact

- **目录结构**: 在 `services/` 下新增 `gateway/` 和 `lobby/` 两个服务目录
- **配置**: 在 `configs/` 下新增服务地址配置文件
- **依赖**: 需要引入 `ws`（WebSocket 库）
- **网络**: Gateway 监听 WebSocket 端口（对外），Lobby 监听 TCP 端口（内部）
- **运行**: 需要分别启动两个服务进程
