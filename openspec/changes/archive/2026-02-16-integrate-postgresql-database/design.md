## Context

当前后端服务（gateway、lobby、room、logsvr、perfsvr）全部使用内存状态，无持久化能力。项目是 TypeScript + Node.js monorepo，使用 zod 做配置校验。lobby 有多实例部署（lobby-1、lobby-2），需要数据库支持并发访问。已有 `packages/config` 提供配置加载，使用 JSON 配置文件 + zod schema 校验。

## Goals / Non-Goals

**Goals:**

- 新建 `packages/database` 包，统一封装 PostgreSQL 连接管理和 Drizzle ORM
- 统一使用 PostgreSQL（本地开发用 Docker PG，生产用独立 PG 实例），消除多数据库方言差异
- 提供连接池管理，支持多实例服务并发访问
- 提供 migration 工具链（drizzle-kit generate / migrate）
- 扩展配置体系，支持 `db` 配置段
- 提供 Docker Compose 本地开发环境

**Non-Goals:**

- 不设计具体的业务表结构（用户表、房间表等），本次只建立基础设施
- 不引入 Redis 缓存层
- 不实现 ORM Repository 层的业务逻辑
- 不做数据库高可用、读写分离

## Decisions

### 1. ORM 选型：Drizzle ORM

选择 Drizzle ORM 而非 Knex/Prisma/TypeORM。理由：
- TypeScript-first，编译期类型安全，与项目大量使用 zod 的风格一致
- 零运行时开销，生成 SQL 接近手写，适合游戏服务器性能要求
- 原生支持 PostgreSQL dialect
- 自带 drizzle-kit migration 工具

替代方案：
- Knex.js：成熟但缺少类型安全的 schema 定义
- Prisma：运行时开销大（Rust engine），schema 文件与 TS 分离
- TypeORM：装饰器风格与项目不符，性能一般

### 2. 数据库统一使用 PostgreSQL

本地开发也使用 PostgreSQL（通过 Docker 启动），不使用 SQLite。理由：
- 消除 SQLite 和 PG 之间的类型差异（Boolean、JSONB、数组、时间戳等）
- 只需维护一份 schema 和一套 migration
- lobby 多实例部署不会有 SQLite 文件锁冲突
- 环境一致性（Dev/Prod Parity），避免"本地跑没问题、上线炸"
- 本地 Docker 启动 PG 只需一行命令，成本极低

### 3. 连接池策略

使用 `pg` 驱动原生的 `Pool` 做连接池管理：
- 开发环境：`min: 1, max: 5`
- 生产环境：`min: 2, max: 10`
- 连接池参数通过配置文件控制

### 4. 包结构设计

```
packages/database/
├── src/
│   ├── index.ts           # 统一导出
│   ├── client.ts          # DB 客户端：创建连接池 + Drizzle 实例
│   ├── schema/            # Drizzle 表定义（初始为空，后续按需添加）
│   │   └── index.ts
│   └── migrate.ts         # Migration 执行入口
├── drizzle/               # drizzle-kit 生成的 migration 文件
├── drizzle.config.ts      # Drizzle Kit 配置
└── tsconfig.json
```

### 5. 配置结构

在现有配置 JSON 中新增顶层 `db` 字段（所有服务共享同一数据库配置）：

```json
{
  "db": {
    "host": "localhost",
    "port": 5432,
    "database": "game_dev",
    "user": "dev",
    "password": "dev123",
    "pool": { "min": 1, "max": 5 }
  },
  "gateway": { ... },
  "lobby": { ... }
}
```

### 6. 本地开发环境

提供 `docker-compose.yml`，包含 PostgreSQL 服务：
- 使用 `postgres:16-alpine` 镜像
- 数据持久化到 Docker volume
- 默认端口 5432

### 7. ID 生成策略

推荐使用 UUID v7（时间有序），跨实例不冲突。具体表设计时再决定，本次基础设施不强制。

## Risks / Trade-offs

- **[本地需要 Docker]** → 开发者需要安装 Docker 来运行 PG。也可以选择直接在 macOS 上 `brew install postgresql@16`，不强制 Docker
- **[连接池泄漏]** → 服务需要在 graceful shutdown 时正确关闭连接池。集成到现有的 lifecycle 包中
- **[Migration 版本管理]** → 多人开发可能产生 migration 冲突。通过 drizzle-kit 的时间戳命名和 git 合并策略解决
- **[初始无业务表]** → 本次只建立基础设施，后续通过 openspec change 逐步添加业务 schema
