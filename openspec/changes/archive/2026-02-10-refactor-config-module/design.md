## Context

当前 `utils/config.ts` 提供全局 `AppConfig` 接口和 `loadConfig()` 函数。所有服务共用一个 monolithic 类型，配置无运行时校验，Logger 需手动传递配置参数，日志级别常量在 Logger 和 LogSvr 各自定义。

## Goals / Non-Goals

**Goals:**
- 提供基于 zod schema 的公共配置模块（`packages/config/`），支持泛型 `loadConfig(schema)`
- 各服务独立定义自己的 zod config schema，只关心自己需要的字段
- 配置加载时自动进行运行时校验，启动时立即发现配置错误
- Logger 自动读取配置，消除手动传参
- 统一日志级别到一处定义
- 配置错误抛异常，不直接 exit

**Non-Goals:**
- 不做配置热更新
- 不做配置中心/远程配置
- 不引入依赖注入框架

## Decisions

### 1. Schema 方案：zod

**选择**: zod 做配置 schema 定义和校验
**理由**: `z.infer<typeof schema>` 实现 schema 即类型，定义一次，校验和类型同步。zod 是零依赖库，轻量。
**备选**: 手写校验 — 重复维护接口和校验逻辑。

### 2. 公共模块位置：packages/config/

**选择**: 新建 `packages/config/` 公共模块
**理由**: 与 `packages/logger/`、`packages/tcp-codec/` 同级，符合现有 monorepo 结构。
**迁移**: 删除 `utils/config.ts`，所有服务改为从 `packages/config/src` 导入。

### 3. loadConfig 泛型函数

**选择**: `loadConfig<T>(schema: z.ZodType<T>): T`
**理由**: 每个服务传入自己的 schema，返回值自动具有正确类型。各服务只需关心自己需要的配置字段。
**流程**: 读取 JSON → `schema.parse(json[serviceName])` 或 `schema.parse(json)` → 返回强类型配置。

考虑到各服务需要从全局 JSON 中提取自己的字段，设计为两层：
- `loadRawConfig()`: 读取并返回整个 JSON 对象
- `loadConfig<T>(schema: z.ZodType<T>): T`: 读取整个 JSON 后用 schema parse，各服务 schema 从全局结构中 pick 自己的部分

### 4. 每个服务段内嵌 logLevel

**选择**: 每个服务配置段中包含 `logLevel` 字段，如 `gateway.logLevel: "info"`
**理由**: 用户要求按服务独立配置日志级别。移除顶层 `logger` 段，更直观。
**配置结构变更**:
```json
{
  "gateway": { "wsPort": 9001, "logLevel": "info" },
  "lobby": { "tcpHost": "127.0.0.1", "tcpPort": 9101, "logLevel": "debug" },
  "logsvr": { "udpPort": 9200, "logLevel": "debug", "logDir": "logs" }
}
```

### 5. Logger 自动读取配置

**选择**: `createLogger(processName)` 内部自动调用 `loadConfig` 获取 `logsvr.udpPort` 和对应服务的 `logLevel`
**设计**: Logger 模块提供 `initLogger(config)` 初始化函数，由服务启动时调用一次，传入已解析的配置。后续 `createLogger(name)` 使用缓存的配置。这样避免 Logger 直接依赖文件系统。

### 6. 统一日志级别常量

**选择**: 在 `packages/logger/src/levels.ts` 中定义 `LOG_LEVELS` 和 `LogLevel` 类型
**理由**: Logger 和 LogSvr 共用同一份定义，消除重复和大小写不一致。

### 7. 错误处理：ConfigError

**选择**: 配置文件不存在或校验失败时抛出 `ConfigError` 异常
**理由**: 可在测试中 catch，不会直接杀死进程。服务入口点自行决定是否 exit。

## Risks / Trade-offs

- **[新增依赖]** → zod 是零依赖库，包体 ~60KB，在服务端场景可接受
- **[Breaking change]** → 所有服务的配置加载代码需要修改 → 一次性重构，服务数量少（3个）
- **[配置结构变更]** → `configs/dev.json` 结构变化 → 同步更新，向前不兼容但目前无生产部署
