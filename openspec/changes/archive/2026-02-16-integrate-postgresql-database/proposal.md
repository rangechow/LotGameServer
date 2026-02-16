## Why

后端服务当前没有任何数据持久化能力，所有状态都存在内存中，服务重启即丢失。需要接入数据库以支持用户数据、游戏状态等持久化存储。统一使用 PostgreSQL 作为数据库（本地开发通过 Docker 运行 PG，生产环境使用独立 PG 实例），避免多数据库方言差异带来的复杂度。使用 Drizzle ORM 作为数据访问层，提供 TypeScript 类型安全的数据库操作。

## What Changes

- 新建 `packages/database` 包：封装 Drizzle ORM + PostgreSQL 连接管理（连接池）
- 新建 Drizzle schema 定义和 migration 基础设施
- 扩展配置体系：在 `configs/*.json` 中新增 `db` 配置段（PG 连接信息、连接池参数）
- 新增 npm 依赖：`drizzle-orm`、`pg`（PostgreSQL 驱动）；devDependencies 新增 `drizzle-kit`、`@types/pg`
- 新增 `docker-compose.yml` 用于本地开发一键启动 PostgreSQL
- 新增数据库 migration 脚本命令（generate / migrate）

## Capabilities

### New Capabilities

- `database-package`: 数据库包，封装 Drizzle ORM 初始化、连接池管理、schema 定义、migration 工具链
- `docker-compose-dev`: Docker Compose 本地开发环境，一键启动 PostgreSQL

### Modified Capabilities

- `service-config`: 配置体系新增 `db` 配置段，支持 PostgreSQL 连接参数和连接池配置

## Impact

- **新增包**: `packages/database/` — 核心数据库抽象层
- **配置文件**: `configs/dev.json`、`configs/dev-lobby2.json` 新增 `db` 字段
- **依赖**: `package.json` 新增 `drizzle-orm`、`pg`、`drizzle-kit`、`@types/pg`
- **开发环境**: 新增 `docker-compose.yml`，本地开发需要 Docker 运行 PostgreSQL
- **部署脚本**: `scripts/deploy-local.sh` 可能需要适配（先启动 PG 再启动服务）
