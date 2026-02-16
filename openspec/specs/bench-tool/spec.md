# bench-tool — 多线程压测工具

## 概述

基于 Node.js `worker_threads` 的多线程 WebSocket 压测工具，专用于 CLICK_COORDINATE_REQ 性能测试。

## 位置

`scripts/bench-click.ts`

## 架构

单文件包含主线程和 Worker 线程逻辑，通过 `isMainThread` 判断运行角色。

### 主线程 (Master)

- 解析命令行参数
- 将 N 个连接均匀分配给 M 个 Worker
- 通过 MessagePort 收集 Worker 的 tick/done 消息
- 聚合统计，输出实时报告（每秒）和最终报告
- 管理 Worker 生命周期

### Worker 线程

- 独立建立 WebSocket 连接（从主线程接收 url、连接数、rate 等配置）
- 使用 `@bufbuild/protobuf` 编码 ClickCoordinateRequest
- 使用自定义帧格式编码 WS 帧（16 字节 header + payload）
- 按 `msgId` 关联请求/响应，计算 RTT
- 通过 tick 消息每秒上报统计数据

### 通信协议

| 方向 | 类型 | 说明 |
|------|------|------|
| Worker → Master | `ready` | Worker 所有连接就绪 |
| Worker → Master | `tick` | 每秒统计快照 (sent/recv/errors/latencies) |
| Worker → Master | `done` | 最终统计 (totalSent/totalRecv/totalErrors) |
| Worker → Master | `error` | 致命错误 |
| Master → Worker | `start` | 所有 Worker 就绪后统一开始 |

## 命令行参数

| 参数 | 短参数 | 类型 | 默认值 | 说明 |
|------|--------|------|--------|------|
| `--connections` | `-c` | number | 10 | 并发 WS 连接数 |
| `--duration` | `-d` | number | 10 | 持续时间（秒） |
| `--rate` | `-r` | number | 100 | 每连接每秒请求数 |
| `--workers` | `-w` | number | CPU 核心数 | Worker 线程数 |
| `--host` | | string | 127.0.0.1 | Gateway 地址 |
| `--port` | | number | 从配置读取 | Gateway WS 端口 |

## 协议常量

| 常量 | 值 | 说明 |
|------|-----|------|
| CMD_CLICK_REQ | 0x01100000 | CLICK_COORDINATE_REQ |
| CMD_CLICK_RESP | 0x01100001 | CLICK_COORDINATE_RESP |
| WS_MAGIC | 0x4C17 | WS 帧魔数 |
| WS_VERSION | 2 | WS 帧版本 |
| WS_HEADER_SIZE | 16 | WS 帧 header 字节数 |

## 使用方式

```bash
npm run bench:click
npm run bench:click -- -c 50 -d 30 -r 200 -w 8
```

## 依赖

- `ws` — WebSocket 客户端
- `@bufbuild/protobuf` — Protobuf 编解码
- `worker_threads` — Node.js 内置多线程
- `ts-node` — Worker 线程中的 TypeScript 支持
