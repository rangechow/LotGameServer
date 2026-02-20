# Tasks: 清理 __LOGSITE__ 和简化 logger 调用

## 背景
logger 模块已重构为自动获取调用位置（通过 Error.stack），不再需要手动传入 `__LOGSITE__` 参数。

## 清理范围

### Handler 文件（移除 __LOGSITE__）
- [x] `services/lobby/src/handlers/login.handler.ts`
- [x] `services/lobby/src/handlers/logout.handler.ts`
- [x] `services/lobby/src/handlers/heartbeat.handler.ts`
- [x] `services/gateway/src/handlers/notify-login.handler.ts`
- [x] `services/gateway/src/handlers/notify-logout.handler.ts`
- [x] `services/gateway/src/handlers/service-register.handler.ts`

### System 文件（移除 __LOGSITE__ + this.logger -> logger）
- [x] `services/lobby/src/systems/client-manager.ts`
- [x] `services/gateway/src/systems/client-connection.ts`
- [x] `services/gateway/src/systems/uplink-router.ts`
- [x] `services/gateway/src/systems/downlink-router.ts`

### Index 文件（移除 __LOGSITE__）
- [x] `services/lobby/src/index.ts`
- [x] `services/gateway/src/index.ts`
- [x] `services/room/src/index.ts`

## 验证
- [x] 类型检查：`npx tsc --noEmit`
- [x] 运行测试：`npm test`
