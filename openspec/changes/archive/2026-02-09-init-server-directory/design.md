## Context

当前 easy-server 仓库仅包含 OpenSpec 工作流配置，没有任何源代码或项目配置。需要从零搭建一个 TypeScript + Node.js monorepo 目录结构，支撑后续多服务并行开发。

## Goals / Non-Goals

**Goals:**

- 建立清晰的 monorepo 目录规范，各目录职责明确、互不耦合
- 配置 TypeScript 编译环境，支持路径别名和项目引用（Project References）
- 为每个子目录提供合理的初始结构，降低后续新增服务/模块的接入成本
- 配置 `.gitignore`，排除构建产物和依赖目录

**Non-Goals:**

- 不引入具体的 Web 框架（Express、Koa 等），由各服务自行选择
- 不配置 CI/CD 流水线
- 不创建具体的业务服务实例，仅搭建骨架
- 不引入 monorepo 管理工具（如 Turborepo、Nx），初期保持简单

## Decisions

### 1. 目录命名与职责划分

采用扁平化顶层目录，各目录按关注点分离：

| 目录 | 职责 | 说明 |
|---|---|---|
| `packages/` | 公共组件 | 可跨服务复用的独立模块，每个子目录是一个包 |
| `projects/` | 项目组件 | 与特定项目绑定的业务模块 |
| `utils/` | 工具函数 | 通用工具函数库，如日志、加密、格式化等 |
| `services/` | 微服务 | 每个子目录是一个独立可部署的服务 |
| `configs/` | 配置文件 | 按环境划分（dev/staging/prod） |
| `tests/` | 测试 | 集成测试和端到端测试（单元测试就近放置） |
| `scripts/` | 运维脚本 | 部署、数据库迁移、种子数据等脚本 |
| `dist/` | 构建产物 | 编译输出目录，Git 忽略 |
| `docs/` | 文档 | 项目文档、API 文档、架构说明 |

**为什么不把 `utils/` 放进 `packages/`？** `utils/` 是轻量工具函数的集合，直接在顶层方便引用；`packages/` 存放有独立边界的模块（如 SDK、中间件等），粒度不同。

### 2. TypeScript 配置策略

采用 **根 tsconfig + 子项目 tsconfig 继承** 的方式：

- 根目录 `tsconfig.json`：定义公共编译选项（`target`、`module`、`strict` 等）
- 各子目录可创建自己的 `tsconfig.json`，通过 `extends` 继承根配置
- 使用 `paths` 别名简化跨目录导入

**为什么不用 TypeScript Project References？** 初期项目结构简单，Project References 增加配置复杂度。当服务数量增长后再引入。

### 3. 包管理与依赖

- 使用根目录 `package.json` 管理公共开发依赖
- 各 `services/` 子目录可拥有独立的 `package.json`（按需）
- 初期不引入 workspace 机制，保持灵活性

### 4. 构建输出

- `dist/` 作为统一构建输出目录，被 `.gitignore` 排除
- 各服务的编译产物输出到 `dist/<service-name>/`

## Risks / Trade-offs

- **[目录过多导致认知负担]** → 通过 `docs/` 中的目录说明文档缓解，各目录内放置 `.gitkeep` 和简要 README
- **[utils 与 packages 职责模糊]** → 在文档中明确约定：纯函数工具放 `utils/`，有独立依赖的模块放 `packages/`
- **[不使用 monorepo 工具]** → 初期项目简单，手动管理成本低。当服务超过 3-5 个时需重新评估
- **[单元测试位置]** → 单元测试就近放置在源码旁（`*.test.ts`），`tests/` 目录仅放集成测试和端到端测试
