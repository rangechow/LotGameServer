## 1. 创建目录结构

- [x] 1.1 创建 9 个顶层目录：`packages/`、`projects/`、`utils/`、`services/`、`configs/`、`tests/`、`scripts/`、`dist/`、`docs/`
- [x] 1.2 在每个空目录中添加 `.gitkeep` 文件

## 2. 初始化项目配置

- [x] 2.1 创建根目录 `package.json`，声明项目名称、版本、描述，添加 `typescript` 和 `@types/node` 为开发依赖
- [x] 2.2 创建根目录 `tsconfig.json`，配置 `target: ES2022`、`module: commonjs`、`moduleResolution: node`、`strict: true`，设置 `outDir: dist`
- [x] 2.3 在 `tsconfig.json` 中配置 `paths` 路径别名（`@packages/*`、`@utils/*`、`@services/*` 等）

## 3. Git 配置

- [x] 3.1 创建 `.gitignore` 文件，排除 `node_modules/`、`dist/`、`*.js.map`、`.env`

## 4. 安装依赖

- [x] 4.1 运行 `npm install` 安装开发依赖
