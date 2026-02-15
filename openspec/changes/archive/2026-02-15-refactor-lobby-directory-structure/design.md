## Context

所有服务当前均为单文件架构：
- **Gateway**（`services/gateway/src/index.ts`，约 360 行）：客户端连接管理（logicId 分配、双向映射）、ServiceRegistry、内部 TcpServer（注册超时、服务注册处理）、下行路由、WebSocket 服务（上行路由、连接/断开事件）、生命周期管理
- **Lobby**（`services/lobby/src/index.ts`，约 210 行）：配置加载、网关连接管理、在线客户端追踪、3 个业务消息 handler、推送/广播函数、生命周期管理
- **Logsvr**（`services/logsvr/src/index.ts`，约 130 行）：UDP 监听、日志解析过滤、按服务按小时文件轮转、生命周期管理

需要建立统一的分层目录规范，并逐服务重构。

## Goals / Non-Goals

**Goals:**
- 建立 handlers / systems / models / components 四层目录规范，适用于所有服务
- 将 gateway、lobby、logsvr 按职责拆分到对应层
- 明确层间依赖方向，禁止反向依赖
- 各服务 index.ts 精简为启动入口

**Non-Goals:**
- 不引入依赖注入框架或 IoC 容器
- 不改变对外网络协议和消息格式
- 不实现具体的 component（仅建立目录约定）
- 不修改 packages/ 下的公共库代码
- 不做跨服务的功能重构

## Decisions

### Decision 1：四层目录规范（全服务统一）

所有服务统一采用以下目录结构（按需裁剪，不强制每层都有文件）：

```
services/<service>/src/
├── index.ts              # 启动入口
├── handlers/             # 协议/消息处理入口
├── systems/              # 服务级单例子系统
├── models/               # 数据结构定义
└── components/           # per-instance 组件（预留）
```

不是每个服务都需要全部四层。例如 logsvr 可能只有 systems/ 而没有 handlers/ 和 models/，因为它不处理协议消息、也没有复杂的数据模型。

**Rationale**: 统一规范降低认知成本，新服务开发时有明确的代码组织模式。按需裁剪避免过度抽象。

### Decision 2：层间调用方向（全服务统一）

```
index.ts → systems（创建、启动）
handlers → systems（调用业务方法）
handlers → models（类型引用）
systems  → models（创建、管理实例）
```

禁止反向依赖。System 之间可以单向依赖（在 index.ts 中注入）。

### Decision 3：System 采用 class 实例化

每个 system 导出一个 class，由 index.ts 实例化并注入依赖。不在模块顶层产生副作用。

**Rationale**: 方便测试时注入 mock 依赖。与现有 TcpClient/TcpServer/Lifecycle 风格一致。

### Decision 4：Gateway 服务拆分方案

```
services/gateway/src/
├── index.ts
├── handlers/
│   └── service-register.handler.ts   # SERVICE_REGISTER_REQ 处理
├── systems/
│   ├── client-connection.ts          # 客户端连接管理（logicId 分配、双向映射）
│   ├── uplink-router.ts              # 上行路由（WS 消息 → 内部 TCP）
│   └── downlink-router.ts            # 下行路由（内部 TCP → WS）
└── models/
    └── client-session.ts             # 客户端会话数据结构
```

Gateway 的职责拆分：
- **ClientConnection system**：logicId 分配、`logicIdByConnId` / `connIdByLogicId` 双向映射、连接/断开事件处理、广播客户端生命周期事件
- **UplinkRouter system**：监听 WS transport 消息，通过 ServiceRegistry + 一致性哈希路由到后端服务
- **DownlinkRouter system**：注册内部 TCP downlink handler，将后端响应路由回 WS 客户端
- **ServiceRegister handler**：处理 SERVICE_REGISTER_REQ，调用 ServiceRegistry 注册，管理注册超时

ServiceRegistry 本身是 packages/ 中的独立模块，不需要拆分。

### Decision 5：Lobby 服务拆分方案

```
services/lobby/src/
├── index.ts
├── handlers/
│   ├── index.ts
│   ├── text.handler.ts
│   ├── click.handler.ts
│   └── multiply.handler.ts
├── systems/
│   ├── client-manager.ts
│   └── gateway-manager.ts
└── models/
    └── player.ts
```

与之前讨论一致：GatewayManager 管理网关连接，ClientManager 管理在线客户端和推送。

### Decision 6：Logsvr 服务拆分方案

```
services/logsvr/src/
├── index.ts
└── systems/
    ├── log-receiver.ts       # UDP 监听 + 消息解析过滤
    └── log-writer.ts         # 按服务按小时文件轮转写入
```

Logsvr 比较简单，不需要 handlers/（不处理协议消息）、不需要 models/（没有复杂数据模型）。只拆分两个 system：接收和写入。

**Alternative considered**: 保持 logsvr 单文件不拆。放弃原因：与规范不一致，且日志写入逻辑（文件轮转、流管理）值得独立封装。

### Decision 7：Handler 注册方式

每个 handler 文件导出一个注册函数，接收 system 实例作为参数。对于有多个 handler 的服务（如 lobby），提供 `handlers/index.ts` 统一注册。对于单个 handler 的服务（如 gateway），可直接在 handler 文件中导出。

## Risks / Trade-offs

- **[Risk] 过度抽象小服务**：logsvr 仅 130 行，拆分可能显得冗余。→ Mitigation：只拆两个 system，保持精简，且建立了一致的规范。
- **[Risk] Gateway 拆分复杂度**：Gateway 各部分耦合较紧（uplink/downlink 都依赖连接映射和 registry）。→ Mitigation：通过 index.ts 注入 system 依赖，保持单向引用。
- **[Risk] System 间依赖**：lobby 的 ClientManager 需要 GatewayManager；gateway 的 UplinkRouter 和 DownlinkRouter 都需要 ClientConnection。→ Mitigation：在 index.ts 中组装注入，单向依赖。
- **[Risk] 重构引入 bug**：三个服务同时重构风险较大。→ Mitigation：纯重构不改变行为，逐服务验证。建议按 logsvr → lobby → gateway 顺序从简到难推进。
