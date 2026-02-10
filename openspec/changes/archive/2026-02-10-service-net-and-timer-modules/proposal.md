## Why

当前 Gateway 和 Lobby 服务中，TCP 网络能力（监听/连接、帧解码、Dispatcher 接线、重连逻辑）直接写在 `index.ts` 业务代码里，高度耦合。如果后续新增服务（如 GameSvr、ChatSvr），每个服务都要重复编写相同的网络管道代码。需要将"网络能力"抽象为一个独立模块，服务通过组合该模块即可获得网络通信能力。

同时，游戏服务器普遍需要时间驱动的事件（定时刷新、超时清理、心跳检测、周期性任务），目前没有统一的定时器抽象。需要设计一个定时器模块，提供与网络模块同等地位的基础能力。

## What Changes

- 新增 `packages/network/` 模块，封装 TCP Server 和 TCP Client 两种角色：
  - **TcpServer**：监听端口，管理多个 peer 连接，自动帧解码 + Dispatcher 分发
  - **TcpClient**：连接远端，自动帧解码 + Dispatcher 分发，断线指数退避重连
  - 服务只需创建实例、注册 handler，即具备网络能力
- 新增 `packages/timer/` 模块，提供时间驱动事件：
  - **TimerManager**：管理定时器生命周期
  - 支持一次性延迟（delay）和周期性重复（interval）两种定时器
  - 提供 add / cancel / clear 操作
  - 定时器 ID 管理，防止泄漏
- **BREAKING** 重写 `services/gateway/src/index.ts`：使用 TcpClient + 网络模块替代手写 TCP 逻辑
- **BREAKING** 重写 `services/lobby/src/index.ts`：使用 TcpServer + 网络模块替代手写 TCP 逻辑

## Capabilities

### New Capabilities
- `network-module`: TCP Server/Client 网络能力模块，封装连接管理、帧解码、Dispatcher 集成、重连策略
- `timer-module`: 定时器模块，提供延迟和周期性时间事件，统一管理定时器生命周期

### Modified Capabilities
- `gateway-service`: 使用 network-module 的 TcpClient 替代手写 TCP 连接和重连逻辑
- `lobby-service`: 使用 network-module 的 TcpServer 替代手写 TCP 服务器逻辑

## Impact

- **新增包**: `packages/network/`, `packages/timer/`
- **重写服务**: Gateway 和 Lobby 的网络管道代码大幅简化
- **协议包不变**: `packages/protocol/` 保持不变，network 模块依赖它
- **对外接口不变**: Gateway WS 端口、Lobby TCP 端口、消息格式均不变，test-client 无需修改
