## Why

服务框架缺少 Handler 级别的性能监控能力和自动化压测工具。在优化服务性能时，无法量化 Handler 的处理延迟和吞吐量，也无法方便地模拟高并发场景进行压力测试。需要一套完整的性能测试工具链：性能监控模块（服务端内嵌）+ 多线程压测工具（客户端模拟）+ 配套的部署/采集脚本。

## What Changes

- 新建 `packages/perf-monitor/` 性能监控模块：PerfMonitor 类（按 cmd 维度收集延迟/QPS/错误统计）、wrapHandlers 非侵入式包装函数、RingBuffer 环形缓冲区
- 新建 `scripts/bench-click.ts` 多线程压测工具：基于 worker_threads，N 个 Worker 线程各自管理 WebSocket 连接，独立发送 CLICK_COORDINATE_REQ 并统计延迟
- 新建 `scripts/deploy-perf.sh` 性能测试部署脚本：带 --inspect 和 CPU Profile 采集能力
- 新建 `scripts/stop-perf.sh` 停止性能测试服务
- 新建 `scripts/trigger-perf.sh` 触发 CPU Profile 采集
- 新建 `services/perfsvr/` 性能数据汇总服务
- 修改 `services/lobby/src/index.ts`：集成 PerfMonitor，用 wrapHandlers 包装所有 handler
- 修改 `scripts/deploy-local.sh` 和 `scripts/deploy-perf.sh`：增加端口占用检查和启动存活验证

## Capabilities

### New Capabilities

- `perf-monitor`: 服务内嵌的 Handler 级性能监控模块，支持延迟分布统计、定期报告、非侵入式集成
- `bench-tool`: 多线程 WebSocket 压测工具，支持并发连接、QPS 控制、实时统计、最终报告
- `perf-deploy`: 性能测试专用部署模式，含 CPU Profile 采集和端口管理

### Modified Capabilities

- `lobby-service`: 集成 PerfMonitor，Handler 自动被性能监控包装
- `build-deploy`: 部署脚本增加端口占用检查和启动存活验证，防止旧进程残留导致启动失败

## Impact

- **packages/**: 新增 `perf-monitor/` 模块
- **scripts/**: 新增 `bench-click.ts`、`deploy-perf.sh`、`stop-perf.sh`、`trigger-perf.sh`、`profiler.ts`
- **services/**: 新增 `perfsvr/`，修改 `lobby/` 集成性能监控
- **perf-data/**: 新目录，存放 CPU Profile 采集文件
