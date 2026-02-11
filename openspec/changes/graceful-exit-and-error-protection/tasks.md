## 1. 创建 packages/lifecycle 模块结构

- [x] 1.1 创建 `packages/lifecycle/` 目录，添加 `src/index.ts` 入口文件和 `tsconfig.json`（参考已有 packages 的结构）
- [x] 1.2 定义 `LifecycleOptions` 接口（`logger: Logger`、`timeoutMs?: number`）和 `ShutdownHook` 类型（`{ name: string; fn: () => void | Promise<void> }`）

## 2. 实现 Lifecycle 核心类

- [x] 2.1 实现 `onShutdown(name, fn)` 方法，将钩子追加到内部数组
- [x] 2.2 实现 `install()` 方法，注册 `SIGTERM`/`SIGINT` 信号处理器和 `uncaughtException`/`unhandledRejection` 处理器
- [x] 2.3 实现 `shutdown(exitCode)` 私有方法：设置 `shuttingDown` 标志位防止重入，启动超时计时器（`setTimeout` + `unref`），按逆序依次执行钩子（每个钩子独立 try-catch），全部完成后调用 `process.exit(exitCode)`
- [x] 2.4 实现重复信号保护：`shuttingDown` 为 true 时再次收到信号，立即 `process.exit(1)`
- [x] 2.5 实现超时强制退出：超时后记录警告日志并调用 `process.exit(1)`

## 3. 为 Lifecycle 模块添加单元测试

- [x] 3.1 测试钩子注册和逆序执行
- [x] 3.2 测试钩子失败不阻断后续钩子
- [x] 3.3 测试退出流程幂等性（多次调用 shutdown 只执行一次钩子序列）

## 4. 集成 Gateway 服务

- [x] 4.1 在 `services/gateway/src/index.ts` 中导入 Lifecycle，创建实例
- [x] 4.2 注册退出钩子：关闭 WebSocket 连接（`wss.clients.forEach(ws => ws.close(1001, 'server shutting down'))`）、关闭 WebSocketServer、调用 `lobbyClient.disconnect()`、调用 `logger.close()`
- [x] 4.3 在服务启动末尾调用 `lifecycle.install()`

## 5. 集成 Lobby 服务

- [x] 5.1 在 `services/lobby/src/index.ts` 中导入 Lifecycle，创建实例
- [x] 5.2 注册退出钩子：调用 `server.stop()`、清空 `onlineClients`、调用 `logger.close()`
- [x] 5.3 在服务启动末尾调用 `lifecycle.install()`

## 6. 集成 LogSvr 服务

- [x] 6.1 在 `services/logsvr/src/index.ts` 中导入 Lifecycle，创建实例（LogSvr 无 Logger 实例，使用 `console` 替代或创建本地 logger）
- [x] 6.2 注册退出钩子：遍历 `streams` Map 对每个 WriteStream 调用 `end()` 并等待 `finish` 事件、调用 UDP `server.close()`
- [x] 6.3 在服务启动末尾调用 `lifecycle.install()`

## 7. 验证与手动测试

- [x] 7.1 构建项目，确认无编译错误
- [ ] 7.2 启动各服务，发送 SIGTERM 验证优雅退出日志输出和退出码
- [ ] 7.3 验证 Gateway 退出时客户端收到 1001 close frame
- [ ] 7.4 验证连续发送两次 SIGTERM 时第二次立即退出
