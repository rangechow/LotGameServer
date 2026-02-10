## ADDED Requirements

### Requirement: 顶层目录结构规范
项目根目录 SHALL 包含以下 9 个顶层目录，各目录职责明确、互不重叠：

| 目录 | 职责 |
|---|---|
| `packages/` | 可跨服务复用的公共组件模块 |
| `projects/` | 项目级别的业务组件 |
| `utils/` | 通用工具函数库 |
| `services/` | 微服务容器，每个子目录为一个独立服务 |
| `configs/` | 各环境配置文件 |
| `tests/` | 集成测试和端到端测试 |
| `scripts/` | 部署、迁移等运维脚本 |
| `dist/` | 构建发布产物输出目录 |
| `docs/` | 项目文档 |

#### Scenario: 初始化后目录完整性检查
- **WHEN** 项目初始化完成
- **THEN** 根目录下 SHALL 存在 `packages/`、`projects/`、`utils/`、`services/`、`configs/`、`tests/`、`scripts/`、`dist/`、`docs/` 共 9 个目录

### Requirement: packages 目录存放公共组件
`packages/` 目录 SHALL 用于存放可跨服务复用的独立模块（如 SDK、中间件、共享类型定义等）。每个子目录 MUST 是一个有独立边界的包。

#### Scenario: 新增公共模块
- **WHEN** 开发者需要创建一个可跨多个服务复用的模块
- **THEN** 该模块 SHALL 创建在 `packages/<module-name>/` 下

### Requirement: projects 目录存放项目组件
`projects/` 目录 SHALL 用于存放与特定项目绑定的业务模块，这些模块不具备跨项目复用性。

#### Scenario: 新增项目业务模块
- **WHEN** 开发者需要创建一个项目特有的业务模块
- **THEN** 该模块 SHALL 创建在 `projects/<project-name>/` 下

### Requirement: utils 目录存放工具函数
`utils/` 目录 SHALL 用于存放纯函数工具（如日志、加密、格式化等），不含有独立依赖的复杂模块。

#### Scenario: 区分 utils 与 packages
- **WHEN** 开发者需要添加一个无外部依赖的纯工具函数
- **THEN** 该函数 SHALL 放置在 `utils/` 目录下
- **WHEN** 开发者需要添加一个有独立依赖和边界的模块
- **THEN** 该模块 SHALL 放置在 `packages/` 目录下

### Requirement: services 目录组织微服务
`services/` 目录 SHALL 作为各微服务的容器。每个子目录 MUST 代表一个独立可部署的服务。

#### Scenario: 新增微服务
- **WHEN** 开发者需要创建一个新的微服务
- **THEN** 该服务 SHALL 创建在 `services/<service-name>/` 下，拥有独立的入口文件

### Requirement: configs 目录按环境组织配置
`configs/` 目录 SHALL 用于存放各环境的配置文件，按环境名划分。

#### Scenario: 多环境配置管理
- **WHEN** 项目需要区分开发、预发、生产环境配置
- **THEN** `configs/` 目录下 SHALL 包含对应环境的配置文件（如 `dev.yaml`、`staging.yaml`、`prod.yaml`）

### Requirement: tests 目录存放集成测试
`tests/` 目录 SHALL 仅用于存放集成测试和端到端测试。单元测试 MUST 就近放置在源码旁（`*.test.ts`）。

#### Scenario: 单元测试与集成测试分离
- **WHEN** 开发者编写单元测试
- **THEN** 测试文件 SHALL 放在对应源码同级目录下，命名为 `<filename>.test.ts`
- **WHEN** 开发者编写集成测试或端到端测试
- **THEN** 测试文件 SHALL 放在 `tests/` 目录下

### Requirement: dist 目录存放构建产物
`dist/` 目录 SHALL 作为统一的构建输出目录。各服务编译产物 MUST 输出到 `dist/<service-name>/`。该目录 MUST 被 `.gitignore` 排除。

#### Scenario: 服务编译输出
- **WHEN** 编译 `services/my-service/` 的 TypeScript 代码
- **THEN** 编译产物 SHALL 输出到 `dist/my-service/`

### Requirement: 每个目录包含 .gitkeep
所有新建的空目录 MUST 包含 `.gitkeep` 文件，确保目录被 Git 跟踪。

#### Scenario: 空目录持久化
- **WHEN** 创建一个新的空目录
- **THEN** 该目录下 SHALL 包含 `.gitkeep` 文件
