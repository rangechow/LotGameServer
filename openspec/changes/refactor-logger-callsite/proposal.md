# Proposal: 重构 logger 模块，废弃 __LOGSITE__

## 背景
当前 logger 模块使用编译后注入的方式替换 `__LOGSITE__` 占位符，流程繁琐，开发体验差：
1. 需要手动在每个日志调用中传入 `__LOGSITE__`
2. 编译后需要运行 `inject-logsite.ts` 脚本进行替换
3. 增加了代码编写的认知负担

## 目标
1. **简化 API**：`logger.debug(msg)` 而非 `logger.debug(__LOGSITE__, msg)`
2. **配置化控制**：开发环境启用 callsite，生产/压测环境可关闭以获得最佳性能
3. **保持向后兼容**：如果代码仍传入 callsite 参数，应能正常工作

## 方案

### 1. 配置项设计
在 `LoggerConfig` 中添加 `enableCallsite` 选项：
- 默认值：`true`（开发友好）
- 生产环境可通过配置设为 `false`

### 2. callsite 获取逻辑
在 `trace.ts` 中新增 `getCallsite()` 函数：
- 使用 `Error.stack` 解析调用栈
- 当 `enableCallsite` 为 `false` 时，直接返回 `-`，无额外开销
- 支持跳过指定深度的栈帧

### 3. API 变更
Logger 方法签名改为：
```typescript
// 新签名（推荐）
debug(msg: string): void
info(msg: string): void
warn(msg: string): void
error(msg: string): void

// 旧签名（向后兼容）
debug(callsite: string, msg: string): void
```

通过重载检测参数数量，自动适配两种调用方式。

### 4. 废弃 inject-logsite.ts
标记为废弃，但保留脚本以便过渡期使用。

## 影响范围
- `packages/logger/src/logger.ts` - 主要修改
- `packages/logger/src/trace.ts` - 添加 callsite 获取逻辑
- `packages/logger/src/global.d.ts` - 移除 `__LOGSITE__` 声明
- `scripts/inject-logsite.ts` - 标记废弃
