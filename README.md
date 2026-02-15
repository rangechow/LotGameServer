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
│   ├── logger/              #   日志工具
│   ├── network/             #   网络模块（TCP/WS）
│   ├── protocol/            #   协议编解码
│   ├── lifecycle/           #   进程生命周期管理
│   └── service-registry/    #   服务注册与路由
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
