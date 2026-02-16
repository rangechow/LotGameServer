## 1. Docker Compose 本地开发环境

- [x] 1.1 创建 `docker-compose.yml`：定义 PostgreSQL 16 服务，端口 5432，数据库 `game_dev`，用户 `dev`，volume 持久化
- [x] 1.2 验证 `docker compose up -d` 能正确启动 PG，并通过 `psql` 连接确认

## 2. 依赖安装

- [x] 2.1 在 `package.json` 中添加 dependencies：`drizzle-orm`、`pg`
- [x] 2.2 在 `package.json` 中添加 devDependencies：`drizzle-kit`、`@types/pg`
- [x] 2.3 执行 `npm install` 安装依赖

## 3. Database 包基础结构

- [x] 3.1 创建 `packages/database/` 目录结构：`src/index.ts`、`src/client.ts`、`src/schema/index.ts`、`src/migrate.ts`、`tsconfig.json`
- [x] 3.2 实现 `src/client.ts`：createDatabase 工厂函数，接收 DB 配置，创建 pg.Pool + Drizzle 实例，提供 close() 方法
- [x] 3.3 实现 `src/schema/index.ts`：空的 schema 导出文件（后续按需添加表）
- [x] 3.4 实现 `src/migrate.ts`：migration 执行入口，调用 drizzle-orm 的 migrate 函数
- [x] 3.5 实现 `src/index.ts`：统一导出 createDatabase、close、schema 等
- [x] 3.6 创建 `drizzle.config.ts`：配置 drizzle-kit 的 schema 路径、migration 输出目录、PG 连接信息

## 4. 配置体系扩展

- [x] 4.1 在 `configs/dev.json` 中新增 `db` 配置段（host、port、database、user、password、pool）
- [x] 4.2 在 `configs/dev-lobby2.json` 中新增相同的 `db` 配置段
- [x] 4.3 定义 `db` 配置的 zod schema（DbConfig），包含连接参数和可选的 pool 参数

## 5. npm scripts

- [x] 5.1 在 `package.json` 中新增 `db:generate` 脚本：调用 drizzle-kit generate
- [x] 5.2 在 `package.json` 中新增 `db:migrate` 脚本：执行 migration
- [x] 5.3 在 `package.json` 中新增 `db:studio` 脚本（可选）：启动 drizzle-kit studio 可视化查看数据库

## 6. 集成验证

- [ ] 6.1 启动 Docker PG，运行 migration，验证连接成功
- [ ] 6.2 在 lobby 服务中尝试初始化 database 客户端，验证启动和关闭正常
- [ ] 6.3 验证不需要数据库的服务（gateway、logsvr）在无 `db` 配置时正常启动
