## Context

项目已完成基础 monorepo 目录搭建（TypeScript + Node.js），现在需要实现第一批服务：Gateway（接入服务）和 Lobby（大厅服务）。这是整个游戏服务端架构的骨架，后续所有业务服务都将基于此模式扩展。

架构概览：

```
客户端 ←─ WebSocket ──→ Gateway ←─ TCP ──→ Lobby
```

## Goals / Non-Goals

**Goals:**

- 实现 Gateway 服务：监听 WebSocket 端口，管理客户端连接生命周期
- 实现 Lobby 服务：监听 TCP 端口，处理业务请求
- 实现 TCP 帧协议：4 字节长度前缀 + text payload，解决粘包/拆包问题
- Gateway 与 Lobby 之间单连接复用，消息携带 connectionId 标识客户端
- 支持双向消息流：请求-响应和 Lobby 主动推送
- 提供静态服务配置方案

**Non-Goals:**

- 不实现具体的业务逻辑（如登录、匹配），Lobby 仅提供消息处理框架
- 不实现负载均衡或多 Lobby 实例支持
- 不实现认证/鉴权
- 不实现消息加密或二进制协议（当前使用 text）
- 不实现断线重连机制

## Decisions

### 1. TCP 帧协议格式

采用 **4 字节大端序（Big-Endian）长度前缀 + UTF-8 text payload**：

```
+----------------+-------------------+
| Length (4 bytes)|  Payload (text)   |
+----------------+-------------------+
```

- Length 表示 payload 的字节长度（不含自身 4 字节）
- 最大单帧 payload：16MB（`0x01000000`），超过则断开连接
- 使用 Big-Endian 字节序，便于调试和跨语言兼容

**为什么不用分隔符方案？** 分隔符（如 `\n`）要求 payload 不能包含分隔符本身，限制了内容灵活性。长度前缀无此限制，且解析效率更高。

### 2. 服务间消息封装格式

在帧的 text payload 中使用 JSON 封装元信息：

```json
{
  "connId": "uuid-of-client-connection",
  "type": "request" | "response" | "push" | "system",
  "data": "业务层 text 内容"
}
```

- `connId`：客户端连接标识，Gateway 分配的 UUID
- `type`：消息类型
  - `request`：客户端 → Lobby 的请求
  - `response`：Lobby → 客户端的响应
  - `push`：Lobby 主动推送给客户端
  - `system`：系统级消息（如连接建立/断开通知）
- `data`：业务层 text 内容，直接透传

**为什么用 JSON 而非自定义格式？** 当前业务层协议是 text，JSON 可读性好、调试方便。性能不是当前瓶颈，后续切换二进制协议时再优化。

### 3. Gateway 连接管理

- 客户端连接时分配 UUID 作为 `connId`
- 使用 `Map<string, WebSocket>` 维护 connId → WebSocket 映射
- 客户端断开时通过 `system` 消息通知 Lobby
- Gateway 启动时建立到 Lobby 的 TCP 连接，断开后自动重连

### 4. Gateway → Lobby 单连接复用

Gateway 与 Lobby 之间维护一条 TCP 长连接，所有客户端消息复用这条连接。

**为什么不用连接池？** 当前仅一个 Lobby 实例，单连接足够。Node.js 的异步 I/O 模型下，单连接的吞吐量已经很高。连接池在多 Lobby 实例场景下再引入。

### 5. Lobby 消息处理架构

Lobby 收到消息后根据 `type` 分发：
- `request`：交给业务处理器，处理完后发送 `response`
- `system`：处理连接事件（如清理该 connId 的状态）
- Lobby 可随时通过 TCP 发送 `push` 类型消息，Gateway 根据 `connId` 转发给对应客户端

### 6. 帧编解码器（Codec）抽取为公共模块

TCP 帧的编码/解码逻辑放在 `packages/tcp-codec/` 下，Gateway 和 Lobby 共同引用。避免两个服务各自实现导致不一致。

### 7. 静态配置方案

使用 JSON 配置文件，按环境区分：

```
configs/
├── dev.json
├── staging.json
└── prod.json
```

配置结构：

```json
{
  "gateway": {
    "wsPort": 8080
  },
  "lobby": {
    "tcpHost": "127.0.0.1",
    "tcpPort": 9001
  }
}
```

服务启动时通过环境变量 `NODE_ENV` 加载对应配置文件。

## Risks / Trade-offs

- **[单连接单点故障]** → Gateway 实现自动重连机制，指数退避重试。Lobby 挂掉期间客户端请求会失败，需要业务层处理
- **[connId 内存泄漏]** → 客户端断开时 Gateway 发送 system 消息通知 Lobby 清理，同时 Gateway 清理自身映射表
- **[JSON 封装性能]** → 当前阶段可接受，后续可替换为 Protobuf 或自定义二进制格式
- **[单 Lobby 实例瓶颈]** → 当前设计不支持多 Lobby，后续需引入服务发现和路由机制
- **[TCP 帧最大长度限制]** → 16MB 上限足够 text 协议使用，超大消息需业务层自行分片
