## Context

Gateway 和 Lobby 服务已实现（TypeScript 源码），当前仅通过 `ts-node` 直接运行。需要完整的构建→部署→测试工具链。

## Goals / Non-Goals

**Goals:**

- 构建脚本将 TS 编译为 JS，输出到 `dist/`，可用 `node` 直接运行
- 每个服务有独立启动脚本，启动编译后的 JS
- 一键部署脚本：构建 + 启动所有服务，方便测试
- 测试客户端验证完整链路

**Non-Goals:**

- 不做 Docker 容器化
- 不做远程部署
- 不做自动化测试框架集成

## Decisions

### 1. 构建方式

使用根 `tsconfig.json` 的 `tsc` 编译全部源码到 `dist/`。构建脚本先清理 `dist/` 再编译，确保干净构建。

### 2. 服务启动脚本

每个服务目录下放 `start.sh`，运行 `dist/` 下编译后的 JS 文件。使用 `node` 而非 `ts-node`，更接近生产环境。

### 3. 一键部署脚本

`scripts/deploy-local.sh` 负责：
1. 执行构建
2. 后台启动 Lobby（先启动，因为 Gateway 依赖它）
3. 等待 Lobby 就绪
4. 后台启动 Gateway
5. 输出 PID 信息，提供停止方式

使用 PID 文件记录进程，方便后续停止。

### 4. 测试客户端

`scripts/test-client.ts` 使用 `ts-node` 运行，连接 Gateway WS，发送 `hello`，验证收到 `world`，输出测试结果后退出。

### 5. Lobby 业务逻辑修改

将 `handleRequest` 中的 echo 逻辑改为：收到 `hello` 回复 `world`，其他消息保持 echo。

## Risks / Trade-offs

- **[构建路径问题]** → 编译后的 JS import 路径需要正确解析，因为使用相对路径导入所以不需要额外的路径映射
- **[一键部署进程管理]** → 使用简单的 PID 文件方式，不引入 PM2 等进程管理器
