# Easy Server

TypeScript + Node.js 微服务游戏服务端框架。

## 架构

```
客户端 ←── WebSocket ──→ Gateway ←── TCP ──→ Lobby
          (port 8080)              (port 9001)
```

- **Gateway**（接入服务）：对外提供 WebSocket，对内通过 TCP 转发到后端服务
- **Lobby**（大厅服务）：监听 TCP，处理业务逻辑，支持主动推送

服务间 TCP 通讯使用自定义帧协议：4 字节大端序长度前缀 + JSON payload。

## 目录结构

```
easy_server/
├── packages/                # 公共组件
│   ├── config/              #   配置加载
│   ├── database/            #   数据库（Drizzle ORM + PostgreSQL）
│   ├── logger/              #   日志工具
│   ├── network/             #   网络模块（TCP/WS）
│   ├── protocol/            #   协议编解码
│   ├── lifecycle/           #   进程生命周期管理
│   └── service-registry/    #   服务注册与路由
├── proto/                   # protobuf 模型定义
│   └── models/              #   数据模型 .proto 文件
├── services/                # 微服务（见下方"服务目录结构规范"）
│   ├── gateway/             #   接入服务（WebSocket ↔ TCP）
│   ├── lobby/               #   大厅服务（业务逻辑）
│   └── logsvr/              #   日志服务（UDP 日志收集）
├── configs/                 # 环境配置
│   └── dev.json             #   开发环境默认配置
├── scripts/                 # 运维脚本
│   ├── build.sh             #   构建（TS → JS）
│   ├── deploy-local.sh      #   一键本地部署
│   └── stop-local.sh        #   停止本地服务
├── tests/                   # 集成测试
└── dist/                    # 构建产物（git 忽略）
```

## 数据库

项目使用 **PostgreSQL** + **Drizzle ORM** 进行数据持久化。数据模型使用 **protobuf** 定义，序列化后以 KV 形式存入数据库（`id` + `data bytea`）。

### 本地启动 PostgreSQL

```bash
# 启动 Docker PostgreSQL（端口 5432，数据库 game_dev，用户 dev/dev123）
docker compose up -d
```

### 数据库迁移

```bash
# 根据 schema 变更生成 migration SQL
npm run db:generate

# 执行待应用的 migration
npm run db:migrate

# 启动 Drizzle Studio 可视化查看数据库（可选）
npm run db:studio
```

### Protobuf 模型定义

数据模型的 protobuf 定义文件存放在 `proto/models/` 目录下，例如 `player.proto`：

```protobuf
syntax = "proto3";
package models;

message PlayerData {
  int64 logic_id = 1;
  int32 gateway_node_id = 2;
}
```

修改 `.proto` 后运行代码生成：

```bash
npm run proto:gen
```

生成的 TypeScript 类型文件位于 `packages/protocol/src/proto/generated/`。

### Model 类生成器

项目提供了 `gen:model` 脚本，可根据 proto message 自动生成 TypeScript Model 类（包含 getter、工厂方法、序列化方法）：

```bash
npm run gen:model -- <protoFile> <messageName> <outputPath>

# 示例：根据 PlayerData 生成 Player 类
npm run gen:model -- packages/protocol/proto/models/player.proto PlayerData services/lobby/src/models/player.ts
```

生成的 Model 类结构：

```typescript
export class Player {
  readonly data: PlayerData;           // protobuf 持久化数据
  get logicId(): bigint { ... }        // 便捷 getter
  get gatewayNodeId(): number { ... }

  static create(init): Player;         // 工厂方法
  static fromBytes(buf): Player;       // 反序列化
  toBytes(): Buffer;                   // 序列化为 protobuf bytes
}
```

**新增 proto 模型的工作流：**

```bash
# 1. 创建 proto 定义
vi packages/protocol/proto/models/<name>.proto

# 2. 生成 protobuf TypeScript 类型
npm run proto:gen

# 3. 自动生成 Model class
npm run gen:model -- packages/protocol/proto/models/<name>.proto <MessageName> services/<svc>/src/models/<name>.ts

# 4. 在生成的文件中添加临时字段和业务方法（按需）
```

**设计原则：**

- `data` 字段为 protobuf 持久化数据，序列化后存入数据库
- 类上可添加不需要持久化的临时字段（如 `lastHeartbeat`）
- 新增 proto 字段后只需改 `.proto` + 重新生成，DB 表结构无需变更（KV 模式）

## 快速开始

### 前置条件

- Node.js 18+
- npm

### 安装依赖

```bash
npm install
```

### 一键部署并测试

```bash
# 构建 + 启动所有服务
scripts/deploy-local.sh

# 运行测试客户端（发送 hello，期望收到 world）
npx ts-node --project tsconfig.json scripts/test-client.ts

# 停止所有服务
scripts/stop-local.sh
```

### 分步操作

```bash
# 1. 构建
scripts/build.sh

# 2. 启动 Lobby（先启动，Gateway 依赖它）
services/lobby/start.sh

# 3. 另开终端，启动 Gateway
services/gateway/start.sh
```

## 配置

配置文件在 `configs/` 目录下，按环境区分。通过 `NODE_ENV` 环境变量选择：

| NODE_ENV | 配置文件 |
|---|---|
| development（默认） | `configs/dev.json` |
| production | `configs/prod.json` |
| staging | `configs/staging.json` |

默认开发配置（`configs/dev.json`）：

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

## 服务间协议

Gateway 和 Lobby 之间使用 TCP 长连接通讯，帧格式：

```
+-------------------+--------------------+
| Length (4 bytes BE)| Payload (UTF-8 JSON)|
+-------------------+--------------------+
```

Payload 为 JSON：

```json
{
  "connId": "客户端连接 UUID",
  "type": "request | response | push | system",
  "data": "业务数据（text）"
}
```

消息类型说明：

| type | 方向 | 用途 |
|---|---|---|
| `request` | Gateway → Lobby | 客户端请求转发 |
| `response` | Lobby → Gateway | 业务响应 |
| `push` | Lobby → Gateway | 主动推送给客户端 |
| `system` | Gateway → Lobby | 连接事件（connected/disconnected） |

## 业务逻辑

当前 Lobby 的处理逻辑：

- 收到 `hello` → 回复 `world`
- 收到其他消息 → echo 原样回复

## 开发指南

### 服务目录结构规范

所有服务 MUST 遵循以下四层架构：

```
services/<service-name>/src/
├── index.ts            # 启动入口（仅负责组装，不含业务逻辑）
├── handlers/           # 协议处理入口，按消息类型分文件
│   ├── index.ts        #   统一注册函数 registerAllHandlers
│   ├── foo.handler.ts  #   处理 FOO_REQ → FOO_RESP
│   └── bar.handler.ts  #   处理 BAR_REQ → BAR_RESP
├── systems/            # 服务级单例子系统，管理 model 生命周期和业务流程
│   ├── xxx-manager.ts  #   如 ClientManager、GatewayManager
│   └── yyy-router.ts   #   如 UplinkRouter、DownlinkRouter
├── models/             # 纯数据结构定义（interface / type）
│   └── player.ts       #   如 Player { logicId, gatewayNodeId }
└── components/         # 可复用聚合逻辑，per-player 或 per-instance（按需创建）
```

#### 层间依赖约束

```
handlers → systems → models     ✅ 允许
handlers → models               ✅ 允许
systems ← handlers              ❌ 禁止（反向依赖）
models  ← systems               ❌ 禁止
models  ← handlers              ❌ 禁止
```

- **index.ts**：纯组装入口。加载配置 → 实例化 systems → 注册 handlers → 启动服务 → 安装 Lifecycle。不含任何业务逻辑。
- **handlers/**：薄层协议适配。解包请求 → 调用 system 方法 → 封装响应。命名格式 `<name>.handler.ts`。
- **systems/**：服务级单例 class。构造函数接收依赖（DI），管理状态和业务流程。通过 `close()` / `stop()` 提供清理方法。
- **models/**：纯 `interface` 或 `type` 定义，零依赖，无运行时导入。
- **components/**：按需创建。当出现 per-player / per-instance 的可复用聚合逻辑时使用。

#### 示例：当前各服务结构

**Gateway**（接入服务）：
```
gateway/src/
├── index.ts
├── handlers/
│   └── service-register.handler.ts   # 后端服务注册
├── systems/
│   ├── client-connection.ts          # 客户端连接管理、logicId 分配
│   ├── uplink-router.ts              # 客户端 → 后端消息路由
│   └── downlink-router.ts            # 后端 → 客户端消息路由
└── models/
    └── client-session.ts             # ClientSession interface
```

**Lobby**（大厅服务）：
```
lobby/src/
├── index.ts
├── handlers/
│   ├── index.ts                      # registerAllHandlers
│   ├── text.handler.ts               # TEXT_REQ → TEXT_RESP
│   ├── click.handler.ts              # CLICK_COORDINATE_REQ → CLICK_COORDINATE_RESP
│   └── multiply.handler.ts           # MULTIPLY_REQ → MULTIPLY_RESP
├── systems/
│   ├── gateway-manager.ts            # Gateway 连接管理
│   └── client-manager.ts             # 在线玩家管理、推送/广播
└── models/
    └── player.ts                     # Player interface
```

**Logsvr**（日志服务）：
```
logsvr/src/
├── index.ts
└── systems/
    ├── log-receiver.ts               # UDP 日志接收与过滤
    └── log-writer.ts                 # 文件写入与小时轮转
```

### 新增服务

1. 在 `services/` 下创建新目录
2. 按上述四层结构组织代码
3. `src/index.ts` 仅做组装，业务逻辑放入 systems/ 和 handlers/
4. 在 `configs/dev.json` 中添加对应配置

### 新增公共模块

- 可跨服务复用的独立模块 → `packages/<module-name>/`

---

## 性能测试

### 概述

项目提供了完整的性能测试工具链，包括：

- **性能监控模块** (`packages/perf-monitor/`) — 服务内嵌的 Handler 级性能指标收集
- **压测工具** (`scripts/bench-click.ts`) — 多线程 WebSocket 压测工具
- **性能采集部署** (`scripts/deploy-perf.sh`) — 带 `--inspect` 和 CPU Profile 采集的部署模式
- **采集触发器** (`scripts/trigger-perf.sh`) — 向运行中的服务发送 SIGUSR2 触发 CPU Profile 采集
- **性能数据服务** (`services/perfsvr/`) — 汇总收集各服务的性能报告

### 性能监控模块 (perf-monitor)

`packages/perf-monitor/src/index.ts` 提供非侵入性的 Handler 性能统计：

**核心组件：**

| 组件 | 说明 |
|------|------|
| `PerfMonitor` | 按 msgType 维度收集统计：请求次数、错误次数、延迟分布 (min/max/avg/p50/p95/p99) |
| `wrapHandlers()` | 包装 `HandlerDef[]`，自动为每个 handler 添加性能采集，零侵入 |
| `RingBuffer` | 固定大小 (默认 10000) 的环形缓冲区，使用 `Float64Array`，避免内存无限增长 |

**使用方式（已集成到 Lobby 服务）：**

```typescript
import { PerfMonitor, wrapHandlers } from '../../packages/perf-monitor/src';

const perfMonitor = new PerfMonitor();
const rawHandlers = createAllHandlers();
const handlers = wrapHandlers(rawHandlers, perfMonitor);

// 启动定期报告（每 10 秒输出一次）
perfMonitor.startReporter(10000, logger);
```

**计时精度：** 使用 `process.hrtime.bigint()` 纳秒级计时。

### 压测工具 (bench-click)

`scripts/bench-click.ts` 是一个基于 `worker_threads` 的多线程 WebSocket 压测工具，
专门用于压测 `CLICK_COORDINATE_REQ` (cmd=0x01100000) 的处理性能。

**架构：**

```
┌───────────────────────────────────────────┐
│              主线程 (Master)                │
│  - 解析参数                                │
│  - 创建/管理 Worker 线程                    │
│  - 聚合统计 (tick/done)                    │
│  - 实时报告 + 最终报告                      │
└───────┬───────────┬───────────┬───────────┘
        │           │           │
   ┌────▼────┐ ┌────▼────┐ ┌────▼────┐
   │Worker #0│ │Worker #1│ │Worker #N│
   │ N1个WS  │ │ N2个WS  │ │ Nn个WS  │
   │ 独立发送 │ │ 独立发送 │ │ 独立发送 │
   └─────────┘ └─────────┘ └─────────┘
```

**命令行参数：**

| 参数 | 短参数 | 说明 | 默认值 |
|------|--------|------|--------|
| `--connections` | `-c` | 并发 WS 连接数 | 10 |
| `--duration` | `-d` | 持续时间（秒） | 10 |
| `--rate` | `-r` | 每连接每秒请求数 | 100 |
| `--workers` | `-w` | Worker 线程数 | CPU 核心数 |
| `--host` | | Gateway 地址 | 127.0.0.1 |
| `--port` | | Gateway WS 端口 | 从配置读取 (9001) |

**使用方式：**

```bash
# 快速压测（默认: 10连接, 10秒, 每连接100QPS, Worker数=CPU核心数）
npm run bench:click

# 自定义参数
npx ts-node --project tsconfig.json scripts/bench-click.ts \
  -c 50 -d 30 -r 200 -w 8

# 指定目标地址
npx ts-node --project tsconfig.json scripts/bench-click.ts \
  --host 192.168.1.100 --port 9001 -c 100 -w 8
```

**统计输出：**

- **实时报告（每秒）**：QPS、发送/响应/错误计数、延迟 p50/p95/p99
- **最终报告**：总请求数、成功/失败/丢失、总QPS、各 Worker QPS、延迟分布 (min/max/avg/p50/p95/p99)

**设计要点：**

1. 每个 Worker 线程有独立的 V8 事件循环，真正的多核并行
2. Worker 中不维护全局增长数组，避免 GC 干扰延迟测量
3. 延迟数据通过 tick 消息上报给主线程汇总
4. 使用 `eval: true` + `ts-node/register` 解决 Worker 线程的 TypeScript 加载

### 完整压测流程

#### 方式一：使用 perf 模式部署（推荐）

```bash
# 1. 构建项目
scripts/build.sh

# 2. 以性能测试模式部署（带 --inspect 和 CPU Profile 采集能力）
scripts/deploy-perf.sh

# 3. 运行压测（按需调整参数）
npm run bench:click -- -c 50 -d 30 -r 200

# 4. (可选) 触发 CPU Profile 采集（压测期间执行）
scripts/trigger-perf.sh

# 5. 查看性能数据
#    - CPU Profile 文件保存在 perf-data/ 目录
#    - 用 Chrome DevTools (Performance) 打开 .cpuprofile 文件分析

# 6. 停止所有服务
scripts/stop-perf.sh
```

#### 方式二：使用普通模式部署

```bash
# 1. 构建 + 一键部署
scripts/deploy-local.sh

# 2. 运行压测
npm run bench:click -- -c 20 -d 10

# 3. 停止服务
scripts/stop-local.sh
```

### 部署脚本端口说明

| 端口 | 服务 | 类型 | 说明 |
|------|------|------|------|
| 9001 | Gateway | WebSocket | 客户端/压测工具连接入口 |
| 9100 | Gateway | TCP | 内部服务通信端口 |
| 9200 | LogSvr | UDP | 日志收集端口 |
| 9300 | Room | TCP | Room 服务内部端口 |

**部署脚本会自动检查并释放被占用的端口**。如果旧进程残留，脚本会自动杀掉占用端口的进程后再启动。

### 已知问题与踩坑记录

#### 1. Worker 线程 `require is not defined`

**原因**：`new Worker(__filename)` 直接让 Node.js 原生加载器处理 `.ts` 文件，Worker 线程不继承主线程的 `ts-node` 环境，`import` 语法被当做 ESM 处理导致 `require()` 不可用。

**解决方案**：使用 `eval: true` 模式创建 Worker，在 Worker 入口先注册 `ts-node`：
```typescript
const workerBootstrap = [
  `require('ts-node').register({ project: '${tsconfigPath}' });`,
  `require('${workerFile}');`,
].join('\n');
new Worker(workerBootstrap, { eval: true, workerData: config });
```

#### 2. `RangeError: Maximum call stack size exceeded`

**原因**：`Array.prototype.push(...largeArray)` 将大数组的所有元素展开为 `push()` 的参数，当数组 >60K 条时超出调用栈限制。

**解决方案**：用 `for` 循环逐个 push 替代展开运算符。

#### 3. 延迟统计持续增长

**原因**：Worker 线程中维护的 `allLatencies: number[]` 全局数组无限增长，在 18K QPS 下几秒后就有数十万条记录。V8 GC 压力导致事件循环阻塞，`process.hrtime.bigint()` 取值偏晚，**测量本身被 GC 污染**。

**解决方案**：Worker 中仅维护每秒重置的 `secLatencies` 小数组，全局延迟数据由主线程通过 tick 消息收集（主线程不做时间敏感操作，GC 不影响测量精度）。

#### 4. 服务启动后进程立即退出

**原因**：旧部署模式（local/perf）的残留进程占用端口，新进程绑定失败后静默退出（输出被 `> /dev/null 2>&1` 吞掉）。

**解决方案**：
- 部署脚本启动前增加 `kill_port_holder()` 端口占用检查
- 启动后 `kill -0` 存活验证，失败立即报错
- 同时调用 `stop-perf.sh` 和 `stop-local.sh` 覆盖两种部署模式
