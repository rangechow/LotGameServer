## Context

项目是 TypeScript + Node.js monorepo，包含 5 个 packages（protocol、timer、network、config、logger）和 3 个 services（gateway、lobby、logsvr）。目前没有任何自动化测试，仅靠 `scripts/test-client.ts` 手动验证 E2E 流程。

## Goals / Non-Goals

**Goals:**
- 选定测试框架并配置好基础设施
- 为 5 个 packages 编写单元测试，覆盖核心逻辑
- 建立测试目录约定和命名规范
- 在 package.json 添加 `test` 脚本

**Non-Goals:**
- 不做 services 层的集成测试（依赖网络/进程，复杂度高）
- 不配置 CI/CD 流水线
- 不追求 100% 覆盖率，优先覆盖核心逻辑路径

## Decisions

### D1: 测试框架选择 vitest
**选择**: vitest
**理由**: 原生支持 TypeScript（无需额外配置 ts-jest），开箱即用的 ESM/CJS 支持，API 与 jest 兼容（describe/it/expect），执行速度快。
**备选**: jest + ts-jest — 需要额外配置 transform，生态更成熟但配置更重。

### D2: 测试文件放置在 `__tests__/` 目录
**选择**: 每个 package 下 `src/__tests__/*.test.ts`
**理由**: 与源码同级，方便就近维护；`__tests__` 是社区常见约定。
**备选**: 顶层 `tests/` 目录 — 对 monorepo 内多包场景不够直观。

### D3: 测试范围优先级
1. **packages/protocol** — header/frame 编解码是二进制协议核心，最易出 bug
2. **packages/timer** — 纯逻辑，易测试
3. **packages/network** — 需要 mock socket，但核心逻辑值得覆盖
4. **packages/config** — schema 校验
5. **packages/logger** — 级别过滤和格式化

### D4: vitest 配置
在项目根目录创建 `vitest.config.ts`，配置 `include: ['packages/**/src/__tests__/**/*.test.ts']`。

## Risks / Trade-offs

- **[Timer 测试依赖真实定时器]** → 使用 vitest 的 `vi.useFakeTimers()` mock 时间
- **[Network 测试需要 TCP socket]** → 使用 `net.createServer` 创建本地 socket pair 或 mock
- **[Protocol proto 加载依赖文件系统]** → proto 相关测试跳过或使用 fixture
