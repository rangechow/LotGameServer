## Context

当前架构中 Gateway 作为 TcpClient 主动连接唯一的 Lobby 服务，消息路由通过逐条 handler 硬编码（`WsMsgCmd.CLICK_COORDINATE_REQ → lobbyClient.sendFrame`）。内部协议 Header 38 字节，`msgType` 为 uint16，无节点寻址能力。

这套架构存在三个瓶颈：
1. 无法动态接入新的后端服务类型（每新增一种服务都要改 Gateway 代码）
2. 不支持同类型服务多实例负载均衡
3. Gateway 多实例时，后端回包无法定向到正确的 Gateway

本设计将连接方向反转、引入服务注册协议、动态 cmd 路由和一致性哈希负载均衡，使 Gateway 成为通用的消息路由网关。

## Goals / Non-Goals

**Goals:**
- 后端服务主动连接 Gateway 并自注册，Gateway 零代码变更即可接入新服务类型
- 基于 cmd→serviceType 的动态路由，消除硬编码转发逻辑
- 同类型服务多实例时，通过一致性哈希实现会话亲和的负载均衡
- 多 Gateway 实例支持，后端服务通过 srcId/destId 定向回包
- 内部协议 Header 统一 msgType 为 uint32，与客户端 WsMsgCmd 一致，消除双重映射

**Non-Goals:**
- 不引入外部服务发现组件（etcd/consul），后端服务通过静态配置连接 Gateway
- 不实现跨 Gateway 的消息转发（每个 Gateway 独立管理自己的客户端连接）
- 不实现服务健康检查或自动摘除（依赖 TCP 连接断开检测）
- 不实现消息队列或持久化（消息仍为同步转发）

## Decisions

### Decision 1: 内部协议 Header 重构为 44 字节

**选择**：version 升级为 2，`msgType` 从 uint16(2B) 扩展为 uint32(4B)，新增 `srcId`(uint16) 和 `destId`(uint16)。

```
新 Header 布局（44 字节，大端序）：
Offset  Size  Type     Field
0       2     uint16   magic       (0xEB17)
2       1     uint8    version     (2)
3       1     uint8    flags
4       4     uint32   msgType     ← 扩展为 4 字节
8       4     uint32   msgId
12      4     uint32   bodyLen
16      2     uint16   srcId       ← 新增
18      2     uint16   destId      ← 新增
20      8     uint64   logicId
28      8     uint64   traceId
36      8     uint64   spanId
```

**理由**：
- `msgType` 扩展为 uint32 后可直接透传客户端的 WsMsgCmd，Gateway 不需要维护 `WsMsgCmd ↔ 内部MsgType` 映射表。系统消息使用保留段 `0x0000-0x00FF`。
- `srcId`/`destId` 提供通用的节点寻址能力，不局限于 Gateway 角色。任何节点间通信都能用此机制路由。
- `srcId`/`destId` 使用 uint16（0-65535），对于服务节点标识绰绰有余。

**备选**：
- 只加 `gatewayId` 字段 → 过于局限，只能标识 Gateway，不支持未来节点间通信场景
- `msgType` 保持 uint16，另建映射表 → 增加维护成本，两套 cmd 体系容易出错

### Decision 2: 连接方向反转 — 后端服务主动连接 Gateway

**选择**：Gateway 在已有的 WebSocket 端口之外，新增一个内部 TCP Server 端口（`internalPort`）。后端服务使用 TcpClient（自带断线重连）主动连接此端口。

**理由**：
- Gateway 是相对稳定的基础设施，后端服务是动态扩缩的。让动态方主动连接稳定方是常见模式。
- 后端服务可以随时启停，Gateway 无需感知后端的地址变化。
- 现有 TcpClient 已具备指数退避重连能力，后端服务断线后自动恢复。

**备选**：
- Gateway 主动连接（维持现状）→ 每增加后端实例都要改 Gateway 配置并重启，扩展性差
- 引入中间件（消息队列/服务发现）→ 当前阶段过于复杂，静态配置已够用

### Decision 3: 服务注册协议

**选择**：后端服务 TCP 连接建立后，必须先发送 `SERVICE_REGISTER_REQ` 进行注册，否则 Gateway 拒绝转发任何业务消息。

```
系统消息类型（保留段 0x0000-0x00FF）：
  CLIENT_CONNECTED       = 0x0001
  CLIENT_DISCONNECTED    = 0x0002
  HEARTBEAT              = 0x0010
  SERVICE_REGISTER_REQ   = 0x0020  ← 新增
  SERVICE_REGISTER_RESP  = 0x0021  ← 新增
```

注册请求 Body（protobuf）：
```protobuf
message ServiceRegisterRequest {
  string service_type = 1;       // "lobby", "battle", "chat"
  string service_id = 2;         // 全局唯一 "lobby-1", "lobby-2"
  repeated uint32 cmds = 3;      // 该服务能处理的 cmd 列表
}

message ServiceRegisterResponse {
  int32 code = 1;                // 0=成功, 1=ID冲突, 2=参数错误
  string message = 2;
  uint32 node_id = 3;            // Gateway 的 nodeId，后端据此建立映射
}
```

**流程**：
1. 后端服务连接 Gateway 内部 TCP 端口
2. 发送 `SERVICE_REGISTER_REQ`，`srcId` 填自己配置的 nodeId
3. Gateway 校验：serviceId 不冲突、cmds 不冲突（同一 cmd 不能由两种不同 serviceType 处理）
4. 校验通过：更新 ServiceRegistry，返回 `SERVICE_REGISTER_RESP(code=0)`，`srcId` 为 Gateway 的 nodeId
5. 后端服务收到响应，建立 `gatewayNodeId → tcpConnection` 映射
6. 连接断开时，Gateway 自动注销该服务实例，更新路由表

**超时机制**：连接建立后 10 秒内未完成注册，Gateway 主动断开。

**理由**：
- 自注册方式让 Gateway 不需要预知后端服务的类型和 cmd，真正做到零代码变更接入新服务
- cmd 冲突检测防止配置错误导致的路由混乱

### Decision 4: Cmd 路由表 — 动态构建

**选择**：Gateway 维护两层数据结构：

```
CmdRouteTable: Map<cmd(uint32), serviceType(string)>
ServicePool:   Map<serviceType(string), ConsistentHashRing<ServiceInstance>>
```

- `CmdRouteTable`：每次服务注册/注销时重建。由所有已注册服务的 cmds 合并而成。
- `ServicePool`：每个 serviceType 对应一个一致性哈希环，环上的节点是该类型的所有在线实例。

**路由流程**（客户端请求）：
1. 客户端 WsMsgCmd 到达 Gateway
2. 查 `CmdRouteTable[cmd]` → 得到 `serviceType`（未找到则丢弃并记录警告）
3. 查 `ServicePool[serviceType]` → 得到哈希环
4. 以 `logicId` 为 key 在哈希环上选择实例 → 得到具体的 `ServiceInstance`
5. 填充 Header（`srcId=gateway.nodeId, destId=instance.nodeId, msgType=cmd`）
6. 通过该实例的 TCP 连接转发

**后端回包路由**：
1. 后端服务处理完毕，回包 Header 中 `srcId=自身nodeId, destId=原请求的srcId`（即 Gateway 的 nodeId）
2. 后端服务根据 `destId` 查自己的 `gatewayNodeId → connection` 映射，选择正确的 Gateway 连接发送
3. Gateway 收到后校验 `destId == 自身nodeId`，然后根据 `logicId` 查找客户端连接并发回

### Decision 5: 一致性哈希负载均衡

**选择**：使用带虚拟节点的一致性哈希算法。

**参数**：
- 哈希函数：FNV-1a 32 位（快速、分布均匀、无外部依赖）
- 虚拟节点数：每个物理节点 150 个虚拟节点（经验值，平衡均匀性和内存）
- 哈希 Key：`logicId` 的低 32 位（bigint 转 uint32）

**行为**：
- 同一个 `logicId` 的请求始终路由到同一个后端实例（会话亲和性）
- 实例新增时，只有少量 logicId 被迁移到新实例
- 实例下线时，其负载均匀分散到剩余实例

**实现**：独立的 `ConsistentHashRing<T>` 类，放在 `packages/consistent-hash/` 下，供 Gateway 引用。

**备选**：
- 轮询/随机 → 无会话亲和性，后端需要额外的共享状态层
- 加权轮询 → 需要配置权重，当前阶段实例是同质的，不需要

### Decision 6: 多 Gateway 实例支持

**选择**：
- 每个 Gateway 从配置中读取自己的 `nodeId`（uint16），由运维保证唯一
- `logicId` 只在单个 Gateway 内唯一（本地自增 bigint），`srcId(gatewayNodeId) + logicId` 构成全局唯一
- 后端服务配置中包含所有 Gateway 的地址列表，启动时逐一连接并注册
- 每个 Gateway 独立维护自己的 ServiceRegistry 和客户端连接映射

**理由**：
- 简单有效，不需要 Gateway 之间互相通信
- nodeId 由配置指定，部署时可控
- logicId 不需要全局唯一，避免了分布式 ID 生成的复杂性

### Decision 7: 配置结构调整

**Gateway 配置段**：
```json
{
  "gateway": {
    "nodeId": 1,
    "wsPort": 9001,
    "internalPort": 9100,
    "logLevel": "debug"
  }
}
```

**Lobby 配置段**：
```json
{
  "lobby": {
    "nodeId": 101,
    "serviceType": "lobby",
    "serviceId": "lobby-1",
    "gateways": [
      { "host": "127.0.0.1", "port": 9100 }
    ],
    "logLevel": "debug"
  }
}
```

- Gateway 不再需要 `lobby` 段（不主动连接任何后端）
- Lobby 不再需要 `tcpPort`（不监听），改为 `gateways` 列表
- `nodeId` 由运维在配置中分配，启动时读取

### Decision 8: Gateway 消息透传 — 消除硬编码 handler

**选择**：Gateway 不再为每个业务消息类型写 handler。改为：

**上行（客户端 → 后端）**：
- NetworkServerModule 收到任意 WsMsgCmd 后，Gateway 统一处理：查路由表 → 选实例 → 重新编码为内部协议帧 → 转发
- 系统事件（连接/断开）仍由 Gateway 主动通知所有相关后端服务

**下行（后端 → 客户端）**：
- Gateway 内部 TcpServer 收到任意帧后，根据 `logicId` 找到客户端连接，根据 `msgType` 作为 WsMsgCmd 直接发回
- 由于 msgType 已统一为 uint32 = WsMsgCmd，无需映射

**CLIENT_CONNECTED / CLIENT_DISCONNECTED 的路由**：
- 客户端连接/断开是系统事件，不属于任何 cmd
- Gateway 需要通知哪些后端服务？方案：广播到所有已注册的后端服务实例
- 后端服务根据自身业务决定是否关心此事件

## Risks / Trade-offs

**[R1] Cmd 冲突检测粒度** → 当前设计中同一 cmd 只能属于一种 serviceType。如果未来需要同一 cmd 路由到多个服务（如审计日志），需要扩展路由逻辑。当前阶段不考虑。

**[R2] 一致性哈希在实例数少时分布不均** → 虚拟节点数 150 可缓解。如果只有 2 个实例，最差情况下负载比可能是 60:40，可接受。

**[R3] 客户端连接/断开广播风暴** → 大量客户端同时连接/断开时，广播到所有后端实例可能产生消息风暴。缓解：后端服务数量有限（几十个实例级别），单条连接/断开通知的开销很小。

**[R4] 协议不兼容，需全量升级** → Header 从 38 字节变为 44 字节，version 从 1 变为 2。所有服务必须同时升级，不支持灰度。缓解：当前服务数量少，全量重启可接受。

**[R5] 注册超时断开可能误杀慢启动服务** → 10 秒超时。缓解：后端服务连接成功后应立即发送注册请求，10 秒绰绰有余。如果确实慢，可调整配置。

## Open Questions

- 暂无。
