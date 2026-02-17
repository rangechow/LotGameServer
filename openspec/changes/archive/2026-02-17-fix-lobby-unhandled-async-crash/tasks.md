# Tasks

- [x] 1. `services/lobby/src/index.ts` — CLIENT_CONNECTED handler 改为 async，await addClient 并 try/catch
- [x] 2. `packages/network/src/tcp-client.ts` — FrameDecoder 回调中 dispatch() 调用加 .catch()
- [x] 3. `packages/network/src/tcp-server.ts` — FrameDecoder 回调中 dispatch() 调用加 .catch()
- [x] 4. 验证：重启客户端后 lobby 不再崩溃，gateway 正常路由消息
