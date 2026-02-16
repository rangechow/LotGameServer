# perf-monitor — 服务性能监控模块

## 概述

提供 Handler 级别的非侵入性性能监控，包括延迟分布、QPS 统计和错误计数。

## 位置

`packages/perf-monitor/src/index.ts`

## 公共 API

### PerfMonitor

```typescript
class PerfMonitor {
  recordStart(cmd: number): () => void;  // 返回 endFn，调用时记录完成
  recordError(cmd: number): void;        // 记录错误
  getStats(): Map<number, CmdStats>;     // 获取所有 cmd 的统计快照
  reset(): void;                         // 重置所有统计
  startReporter(intervalMs: number, logger: Logger): void;  // 启动定期报告
  stopReporter(): void;                  // 停止定期报告
}
```

### wrapHandlers

```typescript
function wrapHandlers(handlers: HandlerDef[], monitor: PerfMonitor): HandlerDef[];
```

非侵入式包装 handler 数组，自动为每个 handler 添加性能采集（try/catch 记录耗时和错误）。

### RingBuffer

固定大小 `Float64Array` 环形缓冲区（默认 10000），用于存储延迟样本，避免内存增长。

## 统计维度

每个 cmd (msgType) 独立统计：

| 指标 | 说明 |
|------|------|
| count | 总请求次数 |
| errorCount | 错误次数 |
| latency min/max/avg | 延迟极值和均值 |
| latency p50/p95/p99 | 延迟百分位 |

## 计时精度

使用 `process.hrtime.bigint()` 纳秒级计时，避免 `Date.now()` 毫秒级精度不足。

## 集成方式

在服务入口 (index.ts) 中：
1. 创建 `PerfMonitor` 实例
2. 用 `wrapHandlers(handlers, monitor)` 包装 handler
3. 调用 `startReporter(intervalMs, logger)` 启动定期报告
4. 在 lifecycle shutdown 中 `stopReporter()`

## 依赖

- `packages/handler-registry/src` — HandlerDef 类型
- `packages/protocol/src` — Header 类型
- `packages/logger/src` — Logger 类型
