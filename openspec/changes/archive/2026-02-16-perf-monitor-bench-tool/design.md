## Context

服务框架已有完整的业务处理链路（客户端 → WebSocket → Gateway → TCP → Lobby），但缺乏性能可观测性。需要在不修改业务代码的前提下，为 Handler 添加性能采集，并提供自动化压测工具来验证服务在高并发下的表现。

## Goals / Non-Goals

**Goals:**

- Handler 级别的性能监控：延迟分布、QPS、错误统计
- 非侵入性集成：使用 wrapHandlers 包装，不修改 handler 原始代码
- 多线程压测：利用 worker_threads 充分使用多核 CPU
- 完整的压测流程：部署 → 压测 → 采集 → 停止
- 健壮的部署脚本：端口冲突自动处理、启动存活检查

**Non-Goals:**

- 不做分布式压测（多机器联合压测）
- 不做 APM 集成（Prometheus/Grafana）
- 不做压测结果自动对比/回归

## Decisions

### 1. 性能监控模块架构

使用 `RingBuffer`（固定大小 Float64Array）存储延迟样本，避免内存无限增长。`PerfMonitor` 按 msgType 维度独立统计。`wrapHandlers` 通过 try/catch 包装自动记录成功/失败和耗时。计时使用 `process.hrtime.bigint()` 纳秒精度。

### 2. 多线程压测架构

选择 Node.js `worker_threads` 而非 `cluster` 模块，因为 worker_threads 更轻量且支持 MessagePort 通信。主线程负责参数解析、Worker 管理和统计聚合；Worker 线程负责 WebSocket 连接和帧编解码。连接按 Worker 数量均匀分配。

### 3. Worker 线程的 TypeScript 加载

由于 Worker 线程不继承主线程的 ts-node 环境，使用 `eval: true` 模式创建 Worker，在 Worker 入口代码中先 `require('ts-node').register()` 再加载实际的 .ts 文件。

### 4. 延迟统计策略

Worker 线程仅维护每秒重置的小数组（secLatencies），不维护全局增长数组。全局延迟数据由主线程通过 tick 消息收集。这避免了 Worker 中 GC 压力导致的测量污染。

### 5. 部署脚本防御性设计

部署脚本在启动服务前：
1. 同时调用 stop-perf.sh 和 stop-local.sh 停止残留进程
2. 用 lsof 检查关键端口（9001/9100/9200/9300）是否被占用，自动杀掉占用者
3. 启动后 kill -0 检查进程是否存活，失败立即报错退出

## Risks / Trade-offs

- **[Worker 内存]** → 每个 Worker 独立加载 protobuf 和 ws 依赖，内存开销约 30-50MB/Worker
- **[延迟精度]** → 跨事件循环 tick 的延迟归属不完全精确（响应可能在下一个统计窗口才到达）
- **[RingBuffer 溢出]** → 默认 10000 样本，高 QPS 下可能只保留最近几百毫秒的数据
