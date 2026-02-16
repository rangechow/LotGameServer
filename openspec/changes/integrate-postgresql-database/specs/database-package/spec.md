## ADDED Requirements

### Requirement: 数据库包提供 Drizzle ORM + PostgreSQL 连接
`packages/database` MUST 封装 Drizzle ORM 和 PostgreSQL 驱动，提供统一的数据库客户端创建接口。

#### Scenario: 创建数据库客户端
- **WHEN** 服务调用 `createDatabase(config)` 并传入 DB 配置
- **THEN** SHALL 创建 `pg.Pool` 连接池并初始化 Drizzle ORM 实例
- **AND** SHALL 返回可直接使用的 Drizzle 数据库实例

#### Scenario: 连接池参数可配置
- **WHEN** 配置中指定 `pool.min` 和 `pool.max`
- **THEN** SHALL 使用指定的连接池参数创建 `pg.Pool`

#### Scenario: 未指定连接池参数
- **WHEN** 配置中未指定 `pool` 字段
- **THEN** SHALL 使用默认值 `min: 1, max: 5` 创建连接池

### Requirement: 数据库客户端支持优雅关闭
数据库客户端 MUST 提供 `close()` 方法，用于优雅关闭连接池。

#### Scenario: 服务关闭时关闭连接池
- **WHEN** 服务调用 `close()` 方法
- **THEN** SHALL 关闭 `pg.Pool` 连接池中所有连接
- **AND** SHALL 等待所有活跃查询完成后再关闭

### Requirement: Schema 定义集中管理
所有 Drizzle 表定义 MUST 放在 `packages/database/src/schema/` 目录下，通过 `schema/index.ts` 统一导出。

#### Scenario: 新增业务表
- **WHEN** 需要新增业务表
- **THEN** SHALL 在 `packages/database/src/schema/` 下创建对应的表定义文件
- **AND** SHALL 在 `schema/index.ts` 中重新导出

### Requirement: Migration 工具链
`packages/database` MUST 提供基于 drizzle-kit 的 migration 工具链。

#### Scenario: 生成 migration 文件
- **WHEN** 开发者修改了 schema 定义
- **THEN** SHALL 能通过 `drizzle-kit generate` 命令生成 SQL migration 文件到 `packages/database/drizzle/` 目录

#### Scenario: 执行 migration
- **WHEN** 服务启动或手动执行 migration
- **THEN** SHALL 能通过 `migrate.ts` 入口执行所有待应用的 migration

#### Scenario: Migration 幂等性
- **WHEN** 同一 migration 被执行多次
- **THEN** SHALL 跳过已执行的 migration，不产生副作用

### Requirement: 数据库连接错误处理
数据库客户端 MUST 在连接失败时抛出明确的错误信息。

#### Scenario: PostgreSQL 不可达
- **WHEN** 创建数据库客户端时 PostgreSQL 服务不可达
- **THEN** SHALL 抛出包含连接信息的错误（host、port）

#### Scenario: 认证失败
- **WHEN** 数据库用户名或密码错误
- **THEN** SHALL 抛出认证失败的错误信息
