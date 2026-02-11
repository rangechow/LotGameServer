## Why

当前服务框架（Gateway、Lobby、LogSvr）没有任何信号处理和异常保护机制。服务在收到 SIGTERM/SIGINT 时直接终止，不会关闭网络连接、刷新日志流或清理定时器，导致客户端连接异常断开、日志数据丢失。同时缺少 `uncaughtException` 和 `unhandledRejection` 处理，未捕获异常会导致进程静默崩溃且无错误记录。

## What Changes

- 新增进程生命周期管理模块，提供统一的信号监听（SIGTERM/SIGINT）和优雅退出流程
- 新增全局异常保护，捕获 `uncaughtException` 和 `unhandledRejection`，记录错误日志后安全退出
- 各服务入口集成生命周期管理，在退出时按依赖顺序清理资源：
  - Gateway：关闭 WebSocket 连接（发送 close frame）、断开 TCP 客户端连接
  - Lobby：关闭 TCP Server、断开所有 peer 连接
  - LogSvr：刷新并关闭所有日志文件写入流、关闭 UDP socket
- 退出流程设置超时保护，超时后强制退出，防止进程挂起

## Capabilities

### New Capabilities
- `process-lifecycle`: 进程生命周期管理——信号监听、优雅退出编排、超时强制退出、全局异常捕获与日志记录

### Modified Capabilities
- `gateway-service`: 集成生命周期管理，退出时关闭 WebSocket 服务和 TCP 客户端连接
- `lobby-service`: 集成生命周期管理，退出时关闭 TCP Server 和所有 peer 连接
- `logsvr-service`: 集成生命周期管理，退出时刷新日志流并关闭 UDP socket

## Impact

- **新增模块**: `packages/lifecycle` — 进程生命周期管理包
- **修改服务入口**: `services/gateway/src/index.ts`、`services/lobby/src/index.ts`、`services/logsvr/src/index.ts` — 集成生命周期钩子
- **部署脚本**: `scripts/stop-local.sh` 可改用发送 SIGTERM + 等待的方式替代直接 kill，配合优雅退出
- **依赖关系**: 新模块依赖 `@easy-server/logger` 进行日志记录，各服务依赖新模块
- **已有清理方法**: `TcpServer.stop()`、`TcpClient.disconnect()`、`Logger.close()`、`TimerManager.clear()` 已存在但从未在退出时调用，本次变更将串联这些方法
