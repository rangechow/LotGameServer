## 1. 构建脚本

- [x] 1.1 创建 `scripts/build.sh`：清理 `dist/`，运行 `tsc` 编译
- [x] 1.2 验证构建输出，确保 `dist/` 下生成正确的 JS 文件

## 2. 服务启动脚本

- [x] 2.1 创建 `services/lobby/start.sh`：使用 node 运行编译后的 lobby
- [x] 2.2 创建 `services/gateway/start.sh`：使用 node 运行编译后的 gateway

## 3. 一键部署与停止

- [x] 3.1 创建 `scripts/deploy-local.sh`：构建 → 启动 Lobby → 等待就绪 → 启动 Gateway → 输出 PID
- [x] 3.2 创建 `scripts/stop-local.sh`：根据 PID 文件停止所有服务

## 4. 修改 Lobby 业务逻辑

- [x] 4.1 修改 `services/lobby/src/index.ts` 的 handleRequest：收到 `hello` 回复 `world`，其他保持 echo

## 5. 测试客户端

- [x] 5.1 创建 `scripts/test-client.ts`：WS 连接 Gateway，发送 `hello`，验证收到 `world`

## 6. 端到端验证

- [x] 6.1 运行 deploy-local.sh 部署服务，运行 test-client 验证完整链路，运行 stop-local.sh 停止服务
