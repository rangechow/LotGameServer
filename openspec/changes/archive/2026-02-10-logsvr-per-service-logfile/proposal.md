## Why

当前 LogSvr 将所有服务的日志写入同一个文件 `app-{YYYY-MM-DD}.log`，不区分来源服务。随着服务增多，单文件混合日志不便于按服务排查问题。需要按服务名分文件，同时文件名加入小时粒度方便定位时间段。

## What Changes

- 修改 LogSvr 的日志文件命名策略：从 `app-{YYYY-MM-DD}.log` 改为 `{serviceName}-{YYYYMMDDHH}.log`
- 每个服务各自一个日志文件，按小时轮转
- 从 UDP 消息的第 3 个字段（processName）提取服务名
- 管理多个 WriteStream（每个 service+hour 组合一个）

## Capabilities

### New Capabilities

（无）

### Modified Capabilities
- `logsvr-service`: 日志文件命名从固定 `app-date.log` 改为按服务名+小时分文件

## Impact

- **修改文件**: `services/logsvr/src/index.ts`
- **日志目录结构变化**: 从单文件变为多文件（如 `gateway-2026021022.log`、`lobby-2026021022.log`）
- **无 API 变更**: UDP 端口和消息格式不变
