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
easy-server/
├── packages/                # 公共组件
│   └── tcp-codec/           #   TCP 帧编解码器（Gateway/Lobby 共用）
├── services/                # 微服务
│   ├── gateway/             #   接入服务（WebSocket → TCP）
│   └── lobby/               #   大厅服务（TCP，业务逻辑）
├── utils/                   # 工具函数
│   └── config.ts            #   配置加载
├── configs/                 # 环境配置
│   └── dev.json             #   开发环境默认配置
├── scripts/                 # 运维脚本
│   ├── build.sh             #   构建（TS → JS）
│   ├── deploy-local.sh      #   一键本地部署
│   ├── stop-local.sh        #   停止本地服务
│   └── test-client.ts       #   测试客户端
├── projects/                # 项目组件（待扩展）
├── tests/                   # 集成测试（待扩展）
├── dist/                    # 构建产物（git 忽略）
└── docs/                    # 文档（待扩展）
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

### 新增服务

1. 在 `services/` 下创建新目录
2. 添加 `tsconfig.json`（继承根配置）
3. 在 `src/index.ts` 中实现服务逻辑
4. 添加 `start.sh` 启动脚本
5. 在 `configs/dev.json` 中添加对应配置

### 新增公共模块

- 可跨服务复用的独立模块 → `packages/<module-name>/`
- 纯工具函数 → `utils/`
