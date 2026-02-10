## 1. 基础设施

- [x] 1.1 安装 zod 依赖
- [x] 1.2 创建 `packages/config/src/index.ts`：`loadConfig(schema)` 泛型函数、`ConfigError` 类、环境映射
- [x] 1.3 删除 `utils/config.ts`

## 2. 日志级别统一

- [x] 2.1 创建 `packages/logger/src/levels.ts`：导出 `LogLevel` 类型、`LOG_LEVELS` 常量
- [x] 2.2 更新 `packages/logger/src/logger.ts`：使用 `levels.ts` 中的常量，`createLogger` 改为 `(processName, logLevel)` 接口，新增 `initLogger({ udpPort })` 初始化函数
- [x] 2.3 更新 `packages/logger/src/index.ts`：导出新增的 levels 和 initLogger

## 3. 配置结构变更

- [x] 3.1 更新 `configs/dev.json`：移除顶层 `logger` 段，各服务段内嵌 `logLevel`

## 4. 服务适配

- [x] 4.1 更新 `services/gateway/src/index.ts`：定义 gateway zod schema，使用新 loadConfig 和 initLogger/createLogger
- [x] 4.2 更新 `services/lobby/src/index.ts`：定义 lobby zod schema，使用新 loadConfig 和 initLogger/createLogger
- [x] 4.3 更新 `services/logsvr/src/index.ts`：定义 logsvr zod schema，使用新 loadConfig 和公共 LOG_LEVELS
- [x] 4.4 更新 `scripts/test-client.ts`：使用新配置模块

## 5. 验证

- [x] 5.1 TypeScript 编译通过，部署并运行测试客户端验证端到端
