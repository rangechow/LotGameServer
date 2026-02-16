## ADDED Requirements

### Requirement: Docker Compose 提供本地 PostgreSQL
项目根目录 MUST 包含 `docker-compose.yml`，定义 PostgreSQL 服务用于本地开发。

#### Scenario: 一键启动本地 PostgreSQL
- **WHEN** 开发者执行 `docker compose up -d`
- **THEN** SHALL 启动 PostgreSQL 16 容器，监听 5432 端口
- **AND** SHALL 自动创建 `game_dev` 数据库和 `dev` 用户

#### Scenario: 数据持久化
- **WHEN** PostgreSQL 容器被重启
- **THEN** SHALL 通过 Docker volume 保留数据，不丢失

#### Scenario: 与开发配置一致
- **WHEN** 本地 PostgreSQL 启动完成
- **THEN** SHALL 其连接参数（host、port、database、user、password）与 `configs/dev.json` 中的 `db` 配置一致

### Requirement: Docker Compose 不影响生产部署
`docker-compose.yml` MUST 仅用于本地开发，不影响生产环境部署流程。

#### Scenario: 生产环境不依赖 Docker Compose
- **WHEN** 生产环境部署服务
- **THEN** SHALL 通过配置文件指向独立的 PostgreSQL 实例，无需使用 docker-compose
