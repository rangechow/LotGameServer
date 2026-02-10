## Why

当前配置模块（`utils/config.ts`）存在多个问题：无运行时校验（`JSON.parse as AppConfig` 无法捕获配置错误）、Logger 配置需手动传参且带 `as any` 类型转换、日志级别常量在 Logger 和 LogSvr 中重复定义且大小写不一致、配置缺失时直接 `process.exit` 不利于测试。需要重构为基于 zod schema 的公共配置模块，各服务独立定义自己的 schema，获得运行时校验和类型安全。

## What Changes

- **BREAKING** 将 `utils/config.ts` 重构为 `packages/config/` 公共模块，提供 `loadConfig(schema)` 泛型函数
- **BREAKING** 移除全局 `AppConfig` 接口，各服务定义自己的 zod schema 和配置类型
- 配置文件结构调整：移除顶层 `logger` 段，改为每个服务段内嵌 `logLevel` 字段
- Logger `createLogger` 改为只接受 `processName`，自动从配置读取 `logLevel` 和 `udpPort`
- 统一日志级别定义到 `packages/logger/`，Logger 和 LogSvr 共用 `LOG_LEVELS` 常量
- 配置校验失败抛出异常（`ConfigError`）替代 `process.exit`
- 新增 `zod` 依赖

## Capabilities

### New Capabilities
- `config-module`: 公共配置模块，提供 zod schema 校验的 `loadConfig(schema)` 泛型函数和 `ConfigError` 错误类型

### Modified Capabilities
- `service-config`: 配置文件结构变更，移除全局 `logger` 段，各服务段内嵌 `logLevel`；校验失败改为抛异常
- `logger-module`: `createLogger` 接口变更，自动读取配置；统一日志级别常量导出
- `logsvr-service`: 使用公共日志级别常量，使用新配置模块加载配置

## Impact

- **新增代码**: `packages/config/src/` — 公共配置模块
- **删除代码**: `utils/config.ts` — 旧配置加载器
- **修改代码**: 所有服务（gateway、lobby、logsvr）的配置加载和 logger 初始化方式
- **修改代码**: `packages/logger/src/logger.ts` — createLogger 接口、统一级别常量
- **修改配置**: `configs/dev.json` — 结构调整
- **修改脚本**: `scripts/test-client.ts` — 使用新配置模块
- **新增依赖**: `zod`
