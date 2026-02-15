## Context

当前 easy_server 只有 Gateway 和 Lobby 两个服务。Lobby 通过 GatewayManager 连接 Gateway 并注册 cmd。服务间没有直连通信机制。

需要新增 Room 服务，它同时扮演两种角色：
1. 通过 GatewayManager 注册到 Gateway（客户端协议端口，当前无 cmd，但框架就绪）
2. 通过独立的 TcpServer 暴露内部协议端口（GET_RANDOM_VALUE），供 Lobby 直连调用

这要求：
- 有一个通用的内部节点连接管理器（InternalNodeManager）
- GatewayManager 需要从 Lobby 抽取为公共包复用
- SystemMsgType 的 cmd 值需要使用 buildCmdBase 计算，遵循统一布局

## Goals / Non-Goals

**Goals:**
- Room 服务作为独立进程运行，具备定时随机值生成、内部协议处理、Gateway 注册三重能力
- InternalNodeManager 作为通用公共包，任何服务都能用它管理内部 TCP 连接
- GatewayManager 作为共享公共包，消除各服务间的重复代码
- 所有 SystemMsgType 的 cmd 值通过 buildCmdBase 计算，遵循 0xSSTPNNNN 布局
- Lobby 的 MULTIPLY_REQ 通过内部 RPC 从 Room 获取随机值

**Non-Goals:**
- 不实现动态服务发现，内部节点连接通过静态配置
- 不实现 Room 的客户端协议处理（当前无客户端 cmd，仅框架就绪）
- 不实现连接池或负载均衡（每个 nodeType 一个连接）

## Decisions

### Decision 1: InternalNodeManager 设计

**选择**：创建 `packages/internal-node/` 公共包，提供 `InternalNodeManager` 类。

- 构造函数接收 `InternalNodeConfig[]`（nodeType、host、port）、logger 和 `responseMsgTypes`（需要监听的响应消息类型列表）
- 为每个配置项创建 TcpClient 和 MessageRequester
- 在 TcpClient 上为每个 responseMsgType 注册 handler，将收到的响应分发给 MessageRequester
- 提供 `getRequester(nodeType)` 获取指定节点的 MessageRequester

**关键设计**：MessageRequester 需要发送预编码帧（包含 msgId 用于 request-response 关联），因此 TcpClient 需要新增 `writeRaw(frame)` 方法。

**理由**：
- 独立包可被任何服务引用
- responseMsgTypes 显式注册，避免 catch-all 拦截正常消息分发
- writeRaw 方法是 TcpClient 的合理扩展，不影响现有 API

### Decision 2: GatewayManager 共享包

**选择**：创建 `packages/gateway-client/` 公共包，将 Lobby 和 Room 中重复的 GatewayManager 代码抽取为共享实现。

- 构造函数接收 config（nodeId、serviceType、serviceId、gateways）、logger 和 handledCmds（默认空数组）
- 各服务通过传入不同的 handledCmds 来声明自己处理的客户端协议 cmd

**理由**：
- Lobby 和 Room 的 GatewayManager 逻辑几乎完全相同（创建 TcpClient、自动注册、处理响应、映射管理）
- 差异仅在 handledCmds 列表，通过构造函数参数化即可

### Decision 3: Room 服务架构

**选择**：Room 服务具有双重端口角色：

1. **TcpServer（internalPort: 9300）**：暴露内部协议，处理 GET_RANDOM_VALUE_REQ
2. **GatewayManager（连接 Gateway internalPort: 9100）**：注册到 Gateway，当前 HANDLED_CMDS 为空

**组件**：
- `RandomValueSystem`：定时器每 60 秒生成 1~100 随机整数，构造时立即生成初始值
- `get-random-value.handler.ts`：在 TcpServer 上处理内部请求，返回当前随机值

**理由**：
- 内部协议不通过 Gateway 路由，确保内部通信和客户端通信隔离
- Gateway 注册框架就绪，未来添加客户端 cmd 只需扩展 HANDLED_CMDS

### Decision 4: SystemMsgType cmd 值使用 buildCmdBase 计算

**选择**：types.ts 中导入 `ServiceId`、`ProtocolType`、`buildCmdBase` from `@rangechow/game-protocol`，计算 cmd 基值：

```ts
const SYSTEM_BASE = buildCmdBase(ServiceId.SYSTEM, ProtocolType.INTERNAL);      // 0x00000000
const ROOM_INTERNAL_BASE = buildCmdBase(ServiceId.ROOM, ProtocolType.INTERNAL); // 0x02000000

GET_RANDOM_VALUE_REQ:  ROOM_INTERNAL_BASE + 0x0000,  // 0x02000000
GET_RANDOM_VALUE_RESP: ROOM_INTERNAL_BASE + 0x0001,  // 0x02000001
```

**理由**：
- 所有 cmd 值遵循统一的 0xSSTPNNNN 布局
- ServiceId 在 game-shared 中集中定义，避免魔法数字
- 通过公式计算而非硬编码，减少人为错误

### Decision 5: 启动顺序

**选择**：deploy-local.sh 中的启动顺序为 Gateway → Room → Lobby。

**理由**：
- Room 需要先启动 TcpServer 监听内部端口
- Lobby 启动后立即通过 InternalNodeManager 连接 Room
- Gateway 作为基础设施最先启动

## Risks / Trade-offs

**[R1] 内部连接无负载均衡** → 每个 nodeType 只有一个连接。如果未来 Room 多实例，需要扩展 InternalNodeManager 支持多连接或一致性哈希。当前阶段单实例足够。

**[R2] 静态配置的局限** → 内部节点地址通过配置文件硬编码。如果 Room 地址变化，需要修改所有依赖服务的配置。可接受，与 Gateway 地址配置方式一致。

**[R3] writeRaw 绕过帧编码** → MessageRequester 通过 writeRaw 发送预编码帧，绕过了 TcpClient 的 sendFrame 编码流程。这是有意为之，因为 requester 需要控制 msgId 等字段。

## Open Questions

- 暂无。
