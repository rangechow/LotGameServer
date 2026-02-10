## Why

项目需要一个清晰、规范的 TypeScript + Node.js 服务器开发 monorepo 目录结构，为后续多服务开发提供统一的代码组织基础。当前项目尚无任何源代码目录，需要从零搭建。

## What Changes

- 新建 `packages/` 目录，存放可复用的公共组件模块
- 新建 `projects/` 目录，存放项目级别的业务组件
- 新建 `utils/` 目录，存放通用工具函数
- 新建 `services/` 目录，作为各微服务的容器（每个服务一个子目录）
- 新建 `dist/` 目录，作为构建发布产物输出目录
- 新建 `docs/` 目录，存放项目文档
- 新建 `configs/` 目录，存放各环境配置文件
- 新建 `tests/` 目录，存放单元测试和集成测试
- 新建 `scripts/` 目录，存放部署、迁移等运维脚本
- 初始化 TypeScript + Node.js 项目基础配置（`package.json`、`tsconfig.json` 等）

## Capabilities

### New Capabilities

- `monorepo-structure`: 定义 monorepo 顶层目录布局规范，包括各目录的职责划分和命名约定
- `typescript-project-config`: TypeScript + Node.js 项目的基础配置，包括编译选项、模块解析、路径别名等

### Modified Capabilities

（无，这是全新项目）

## Impact

- **目录结构**: 从零创建完整的项目骨架，影响整个仓库布局
- **依赖**: 需要引入 `typescript`、`@types/node` 等基础开发依赖
- **构建**: 需要配置 TypeScript 编译和构建流程
- **Git**: 需要配置 `.gitignore` 排除 `dist/`、`node_modules/` 等目录
