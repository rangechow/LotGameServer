## 1. 性能监控模块

- [x] 1.1 创建 `packages/perf-monitor/src/index.ts`：RingBuffer、PerfMonitor、wrapHandlers
- [x] 1.2 PerfMonitor 按 cmd 维度统计：请求次数、错误次数、延迟 (min/max/avg/p50/p95/p99)
- [x] 1.3 RingBuffer 使用 Float64Array 固定大小环形缓冲区
- [x] 1.4 wrapHandlers 非侵入式包装 HandlerDef[]

## 2. Lobby 服务集成

- [x] 2.1 修改 `services/lobby/src/index.ts`：创建 PerfMonitor 实例
- [x] 2.2 使用 wrapHandlers 包装所有 handler
- [x] 2.3 启动定期性能报告 (每 10 秒)
- [x] 2.4 在 lifecycle shutdown 中停止 reporter

## 3. 多线程压测工具

- [x] 3.1 创建 `scripts/bench-click.ts`：主线程 + Worker 线程架构
- [x] 3.2 主线程：参数解析、Worker 管理、统计聚合、实时/最终报告
- [x] 3.3 Worker 线程：WebSocket 连接、帧编码、发送/接收、延迟计算
- [x] 3.4 Worker 通信协议：ready/tick/done/error 消息
- [x] 3.5 修复 Worker 线程 TypeScript 加载问题（eval + ts-node/register）
- [x] 3.6 修复 push(...largeArray) 栈溢出问题（改用 for 循环）
- [x] 3.7 修复延迟统计 GC 污染问题（移除 Worker 中的全局增长数组）
- [x] 3.8 在 package.json 中添加 bench:click script

## 4. 性能测试部署脚本

- [x] 4.1 创建 `scripts/deploy-perf.sh`：带 --inspect 的部署模式
- [x] 4.2 创建 `scripts/stop-perf.sh`：停止 perf 模式服务
- [x] 4.3 创建 `scripts/trigger-perf.sh`：触发 CPU Profile 采集
- [x] 4.4 创建 `scripts/profiler.ts`：CPU Profile 采集器
- [x] 4.5 创建 `services/perfsvr/`：性能数据汇总服务

## 5. 部署脚本健壮性改进

- [x] 5.1 deploy-perf.sh 增加端口占用检查 (kill_port_holder)
- [x] 5.2 deploy-perf.sh 增加启动存活验证 (kill -0)
- [x] 5.3 deploy-local.sh 增加相同的端口检查和存活验证
- [x] 5.4 两个部署脚本都同时调用 stop-perf.sh 和 stop-local.sh
- [x] 5.5 端口清单覆盖 9001/9100/9200/9300 四个关键端口

## 6. 文档更新

- [x] 6.1 README.md 新增性能测试章节
- [x] 6.2 记录完整压测流程和使用方式
- [x] 6.3 记录已知问题与踩坑记录
