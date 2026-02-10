## 1. 配置扩展

- [x] 1.1 更新 `utils/config.ts` 中 `AppConfig` 接口，新增 `logsvr` 和 `logger` 配置段
- [x] 1.2 更新 `configs/dev.json`，添加 logsvr 和 logger 默认配置

## 2. Logger 客户端库

- [x] 2.1 创建 `packages/logger/src/trace.ts`：AsyncLocalStorage trace 上下文管理，提供 `runWithTrace` 和 `getTraceContext`
- [x] 2.2 创建 `packages/logger/src/logger.ts`：Logger 类实现，包含日志格式化、级别过滤、UDP 发送、调用位置获取
- [x] 2.3 创建 `packages/logger/src/index.ts`：模块导出

## 3. LogSvr 服务

- [x] 3.1 创建 `services/logsvr/src/index.ts`：UDP 服务端，接收日志、二次级别过滤、日期轮转文件写入、控制台输出
- [x] 3.2 创建 `services/logsvr/start.sh`：LogSvr 启动脚本

## 4. 部署脚本更新

- [x] 4.1 更新 `scripts/deploy-local.sh`：在 Lobby 之前启动 LogSvr
- [x] 4.2 更新 `scripts/stop-local.sh`：停止 LogSvr 进程
- [x] 4.3 更新 `package.json`：添加 `start:logsvr` 脚本

## 5. 集成验证

- [x] 5.1 在 Gateway 和 Lobby 中集成 Logger 替代 console.log，验证日志输出
