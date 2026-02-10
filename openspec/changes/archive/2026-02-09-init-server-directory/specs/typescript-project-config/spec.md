## ADDED Requirements

### Requirement: 根 tsconfig.json 配置
项目根目录 MUST 包含 `tsconfig.json`，定义全局 TypeScript 编译选项。MUST 启用严格模式（`strict: true`）。

#### Scenario: TypeScript 严格模式
- **WHEN** 开发者编写 TypeScript 代码
- **THEN** 编译器 SHALL 以严格模式检查类型，包括 `strictNullChecks`、`noImplicitAny` 等

### Requirement: 编译目标与模块系统
根 `tsconfig.json` MUST 设置合理的编译目标和模块系统：
- `target` SHALL 为 `ES2022` 或更高
- `module` SHALL 为 `commonjs`（兼容 Node.js 运行时）
- `moduleResolution` SHALL 为 `node`

#### Scenario: Node.js 兼容性
- **WHEN** TypeScript 代码编译完成
- **THEN** 输出的 JavaScript MUST 可直接在 Node.js 18+ 运行时执行

### Requirement: 路径别名配置
根 `tsconfig.json` SHALL 配置 `paths` 别名，简化跨目录模块导入。

#### Scenario: 使用路径别名导入
- **WHEN** 开发者在 `services/` 中的代码需要引用 `utils/` 下的模块
- **THEN** 可使用别名路径（如 `@utils/xxx`）代替相对路径导入

### Requirement: 子项目 tsconfig 继承
各子目录（`services/`、`packages/` 等）的 `tsconfig.json` SHALL 通过 `extends` 继承根配置，仅覆盖必要的差异选项。

#### Scenario: 服务自定义编译选项
- **WHEN** 某个服务需要不同的 `outDir` 配置
- **THEN** 该服务目录下的 `tsconfig.json` SHALL 继承根配置并仅覆盖 `outDir`

### Requirement: package.json 初始化
项目根目录 MUST 包含 `package.json`，声明项目元信息和开发依赖。MUST 包含以下开发依赖：
- `typescript`
- `@types/node`

#### Scenario: 开发依赖安装
- **WHEN** 开发者克隆仓库并运行 `npm install`
- **THEN** TypeScript 编译器和 Node.js 类型定义 SHALL 被安装

### Requirement: .gitignore 配置
项目根目录 MUST 包含 `.gitignore` 文件，排除以下目录和文件：
- `node_modules/`
- `dist/`
- `*.js.map`
- `.env`

#### Scenario: 构建产物不入库
- **WHEN** 开发者执行 `git status`
- **THEN** `dist/` 目录和 `node_modules/` 目录下的文件 SHALL 不被 Git 跟踪
