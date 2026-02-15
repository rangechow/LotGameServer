### Requirement: 构建脚本编译 TypeScript
`scripts/build.sh` MUST 清理 `dist/` 目录后使用 `tsc` 编译全部 TypeScript 源码。

#### Scenario: 执行构建
- **WHEN** 运行 `scripts/build.sh`
- **THEN** SHALL 清理 `dist/` 目录并编译所有 TS 文件到 `dist/`

### Requirement: 各服务独立启动脚本
每个服务目录下 MUST 包含 `start.sh`，使用 `node` 运行编译后的 JS 文件。

#### Scenario: 启动 Lobby 服务
- **WHEN** 运行 `services/lobby/start.sh`
- **THEN** SHALL 使用 `node` 启动 `dist/services/lobby/src/index.js`

#### Scenario: 启动 Gateway 服务
- **WHEN** 运行 `services/gateway/start.sh`
- **THEN** SHALL 使用 `node` 启动 `dist/services/gateway/src/index.js`

#### Scenario: 启动 Room 服务
- **WHEN** 运行 `services/room/start.sh`
- **THEN** SHALL 使用 `node` 启动 `dist/services/room/src/index.js`

### Requirement: 一键本地部署脚本
`scripts/deploy-local.sh` MUST 依次执行构建、启动 Lobby、启动 Gateway，并记录 PID 以便停止。

#### Scenario: 一键部署
- **WHEN** 运行 `scripts/deploy-local.sh`
- **THEN** SHALL 先构建，再后台启动 Gateway，启动 Room，等待就绪后后台启动 Lobby，输出所有服务的 PID

#### Scenario: 停止已部署的服务
- **WHEN** 运行 `scripts/stop-local.sh`
- **THEN** SHALL 根据 PID 文件停止 Lobby、Room 和 Gateway 进程
