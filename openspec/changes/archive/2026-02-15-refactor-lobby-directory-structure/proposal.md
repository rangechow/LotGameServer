## Why

所有服务（gateway 约 360 行、lobby 约 210 行、logsvr 约 130 行）当前均为单文件架构，所有逻辑集中在各自的 `index.ts` 中。随着业务增长，这种结构难以维护和测试。需要建立统一的服务分层目录规范，并对所有现有服务进行重构，为后续开发奠定可扩展的基础。

## What Changes

- 建立全服务统一的四层目录规范：handlers / systems / models / components
- **Gateway 服务重构**：拆分客户端连接管理、服务注册、上行路由、下行路由为独立 system 和 handler
- **Lobby 服务重构**：拆分在线管理、网关连接、消息处理、推送广播为独立 system 和 handler
- **Logsvr 服务重构**：拆分 UDP 监听、日志解析过滤、文件写入为独立 system
- 各服务 `index.ts` 精简为启动入口，只负责加载配置、实例化 system、组装启动流程
- **BREAKING**：lobby 的 `pushTo()` / `broadcast()` 不再从 `index.ts` 直接导出，移入 system 层

## Capabilities

### New Capabilities
- `service-directory-structure`: 全服务统一的四层目录结构约定（handlers / systems / components / models）以及层间调用方向约束

### Modified Capabilities
- `lobby-service`: 重构现有 lobby 服务实现，从单文件拆分为分层目录结构
- `gateway-service`: 重构现有 gateway 服务实现，从单文件拆分为分层目录结构
- `logsvr-service`: 重构现有 logsvr 服务实现，从单文件拆分为分层目录结构

## Impact

- **代码**：`services/gateway/src/`、`services/lobby/src/`、`services/logsvr/src/` 全部受影响，各 index.ts 大幅重构，新增多个文件
- **API**：lobby 的 `pushTo` / `broadcast` 导出路径变更
- **依赖**：无新增外部依赖，仅内部模块拆分
- **测试**：重构后各层可独立测试，system 和 handler 的职责更清晰
