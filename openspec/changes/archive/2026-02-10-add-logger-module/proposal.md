## Why

各服务当前使用 `console.log/warn/error` 输出日志，缺少统一格式、级别过滤、trace 追踪和持久化存储。需要一个集中式日志系统，通过 UDP 收集各服务日志、支持两层级别过滤、自动 trace 传播、按日期轮转写入文件。

## What Changes

- 新增 `packages/logger/` 公共日志客户端模块，提供 `debug/info/warn/error` 日志方法
- 新增 `services/logsvr/` 日志服务，监听 UDP 端口接收日志，按日期轮转写入文件
- 日志格式采用管道符分隔：`时间|级别|进程名|PID|文件:行号|traceId|spanId|消息内容`
- 使用 AsyncLocalStorage 自动传播 traceId/spanId，空值用 `-` 占位
- 两层日志级别过滤：服务端预过滤 + logsvr 最终过滤（logsvr 更严格）
- UDP 端口通过配置文件指定（`configs/dev.json` 新增 `logsvr` 配置段）
- 各服务和 logsvr 各自可配置日志级别

## Capabilities

### New Capabilities
- `logger-module`: 公共日志客户端库，提供日志 API、级别过滤、UDP 发送、AsyncLocalStorage trace 传播
- `logsvr-service`: 日志收集服务，UDP 接收、级别过滤、日期轮转文件写入

### Modified Capabilities
- `service-config`: 配置文件新增 `logsvr` 配置段（UDP 端口、日志级别等）

## Impact

- **新增代码**: `packages/logger/src/`、`services/logsvr/src/`
- **修改配置**: `configs/dev.json` 新增 logsvr 相关配置
- **修改类型**: `utils/config.ts` 中 `AppConfig` 接口需扩展 logsvr 配置
- **修改脚本**: `scripts/deploy-local.sh`、`scripts/stop-local.sh` 需包含 logsvr 的启停
- **新增脚本**: `services/logsvr/start.sh`
- **依赖**: 无新外部依赖，仅使用 Node.js 内置 `dgram`、`fs`、`async_hooks` 模块
