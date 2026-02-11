## Why

项目目前没有任何自动化测试，所有验证依赖手动 E2E（test-client.ts）。随着模块数量增长，缺乏单元测试会导致回归风险增大、重构信心不足。现在建立测试基础设施和规范，能以最低成本保障后续开发质量。

## What Changes

- 引入 vitest 作为测试框架（零配置、原生 TypeScript 支持、快速）
- 为现有 5 个 packages 添加单元测试：
  - `packages/protocol` — header 编解码、frame 编解码、dispatcher 分发、requester 请求-响应
  - `packages/timer` — TimerManager delay/interval/cancel/clear
  - `packages/network` — TcpServer 和 TcpClient（使用 mock socket）
  - `packages/config` — loadConfig schema 校验
  - `packages/logger` — 日志级别过滤、格式化输出
- 在 package.json 添加 `test` 脚本
- 建立单元测试规范：所有后续新增模块必须附带单元测试

## Capabilities

### New Capabilities
- `unit-test-policy`: 单元测试基础设施与规范，定义测试框架选择、目录约定、覆盖率要求、新模块必须附带测试的规则

### Modified Capabilities
（无需修改现有 spec 的行为要求）

## Impact

- 新增 devDependency: vitest
- 每个 package 下新增 `__tests__/` 目录
- package.json 新增 `test` 脚本
- tsconfig.json include 已包含 `packages/**/*.ts`，无需修改
