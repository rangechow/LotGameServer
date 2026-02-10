## 1. Timer 模块

- [x] 1.1 创建 `packages/timer/src/timer-manager.ts`：TimerManager 类（addDelay、addInterval、cancel、clear、size）
- [x] 1.2 创建 `packages/timer/src/index.ts`：公共导出

## 2. Network 模块 — TcpServer

- [x] 2.1 创建 `packages/network/src/tcp-server.ts`：TcpServer 类（监听端口、多 peer 管理、FrameDecoder + Dispatcher 自动接线、sendFrame、onConnect/onDisconnect 回调）
- [x] 2.2 确保 HandlerContext 的 reply/push 自动路由到发送方 peer 的 socket

## 3. Network 模块 — TcpClient

- [x] 3.1 创建 `packages/network/src/tcp-client.ts`：TcpClient 类（连接远端、FrameDecoder + Dispatcher 自动接线、指数退避重连、sendFrame、onConnect/onDisconnect 回调）

## 4. Network 模块导出

- [x] 4.1 创建 `packages/network/src/index.ts`：导出 TcpServer、TcpClient

## 5. 服务适配

- [x] 5.1 重写 `services/lobby/src/index.ts`：使用 TcpServer 替代手写 net.createServer 逻辑
- [x] 5.2 重写 `services/gateway/src/index.ts`：使用 TcpClient 替代手写 TCP 连接和重连逻辑

## 6. 验证

- [x] 6.1 TypeScript 编译通过，部署并运行 test-client 验证 hello→world 端到端
