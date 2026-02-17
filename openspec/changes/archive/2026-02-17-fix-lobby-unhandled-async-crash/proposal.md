# Fix: Lobby 进程因未捕获 async rejection 崩溃

## 问题

客户端首次连接正常，重启客户端后 gateway 报错 `cmd 0x1100000 has no registered service type, dropping`。
根因是 lobby 进程已经崩溃退出，导致 gateway 的 `cmdRouteTable` 被清空。

## 根因分析

1. **`CLIENT_CONNECTED` handler 未 await async 方法** — `lobby/src/index.ts` 中 handler 调用 `clientManager.addClient()`（async 方法，内部 `await Player.load()`），但 handler 本身不是 async，也没有 `.catch()`。当数据库操作失败时产生 unhandled promise rejection，Node.js v15+ 默认终止进程。

2. **`TcpClient` / `TcpServer` 的 `dispatch()` 返回的 Promise 未 catch** — `FrameDecoder` 回调中调用 `this.dispatch(...)` 但未捕获返回的 Promise rejection，作为防御层也需要加上。

## 修复

1. `services/lobby/src/index.ts` — `CLIENT_CONNECTED` handler 改为 `async`，加 `await` + `try/catch`
2. `packages/network/src/tcp-client.ts` — `dispatch()` 调用加 `.catch()`
3. `packages/network/src/tcp-server.ts` — `dispatch()` 调用加 `.catch()`
