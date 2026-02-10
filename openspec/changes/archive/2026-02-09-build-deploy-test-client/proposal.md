## Why

Gateway 和 Lobby 服务已开发完成，但缺少构建、部署和测试工具链。需要构建脚本将 TypeScript 编译为可部署的 JavaScript，需要各服务独立的启动脚本，需要一键部署脚本方便测试，以及一个测试客户端来验证端到端链路。同时 Lobby 的 echo 逻辑需要改为实际业务响应（收到 `hello` 回复 `world`）。

## What Changes

- 每个服务目录下新增独立的启动脚本（`start.sh`）
- 新建 `scripts/build.sh` 构建脚本，编译 TypeScript 到 `dist/`
- 新建 `scripts/deploy-local.sh` 一键部署脚本：构建 → 启动所有服务
- 新建测试客户端 `scripts/test-client.ts`：通过 WS 连接 Gateway，发送 `hello`，验证收到 `world`
- 修改 Lobby 的 `handleRequest`：收到 `hello` 回复 `world`

## Capabilities

### New Capabilities

- `build-deploy`: 构建编译和本地部署脚本，包括各服务独立启动脚本和一键部署
- `test-client`: WebSocket 测试客户端，用于端到端链路验证

### Modified Capabilities

- `lobby-service`: handleRequest 逻辑从 echo 改为收到 `hello` 回复 `world`

## Impact

- **脚本**: `scripts/` 下新增 build、deploy-local 脚本
- **服务目录**: 各 `services/<name>/` 下新增 `start.sh`
- **Lobby 逻辑**: handleRequest 行为变更
- **dist/**: 构建产物目录将被实际使用
