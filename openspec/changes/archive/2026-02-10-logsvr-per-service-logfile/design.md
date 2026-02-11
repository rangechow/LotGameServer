## Context

LogSvr 收到的 UDP 消息格式为 `timestamp|LEVEL|processName|pid|callSite|traceId|spanId|message`，其中 processName（第 3 字段）就是服务名（如 `gateway`、`lobby`、`logsvr`）。当前所有消息写入同一个 `app-{YYYY-MM-DD}.log` 文件。

## Goals / Non-Goals

**Goals:**
- 按 processName 分文件写日志
- 文件名格式 `{processName}-{YYYYMMDDHH}.log`，精确到小时
- 管理多个 WriteStream，避免文件句柄泄漏

**Non-Goals:**
- 不改变 UDP 消息格式
- 不改变 logger 客户端

## Decisions

### 1. 多 WriteStream 管理

使用 `Map<string, WriteStream>` 管理活跃的流，key 为 `{processName}-{YYYYMMDDHH}`。当小时轮转时，关闭旧时段的流。

### 2. 从消息中解析 processName

在已有的 level 解析基础上，继续解析第 3 个 pipe 分隔字段作为 processName。

### 3. 无法解析 processName 时的 fallback

如果消息格式不符合预期（少于 3 个字段），使用 `unknown` 作为 processName。

## Risks / Trade-offs

- **[Trade-off] 多文件 vs 单文件**: 文件数增多，但每个文件更聚焦，便于排查。
- **[Risk] 文件句柄数量**: 每个 service+hour 组合一个 fd → Mitigation: 小时轮转时关闭旧流，活跃 fd 数 = 服务数。
