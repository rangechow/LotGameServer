## 1. 协议层扩展

- [x] 1.1 `types.ts` — 导入 `ServiceId`、`ProtocolType`、`buildCmdBase`，定义 `SYSTEM_BASE` 和 `ROOM_INTERNAL_BASE`，`SystemMsgType` 使用公式计算 cmd 值
- [x] 1.2 `types.ts` — 新增 `GET_RANDOM_VALUE_REQ: ROOM_INTERNAL_BASE + 0x0000` 和 `GET_RANDOM_VALUE_RESP: ROOM_INTERNAL_BASE + 0x0001`
- [x] 1.3 `messages.proto` — 新增 `GetRandomValueRequest`（空消息）和 `GetRandomValueResponse { int32 value = 1; }`
- [x] 1.4 `message.ts` — `SERVICE_INTERNAL_MESSAGES` Set 添加新消息名，`systemMsgTypeToName` 添加映射
- [x] 1.5 `proto.ts` — `SERVICE_INTERNAL_MESSAGES` Set 添加新消息名

## 2. TcpClient 扩展

- [x] 2.1 `tcp-client.ts` — 新增 `writeRaw(frame: Buffer)` 公开方法，直接写入 socket

## 3. GatewayManager 公共包

- [x] 3.1 创建 `packages/gateway-client/src/index.ts`，实现共享 GatewayManager 类
- [x] 3.2 GatewayManager 构造函数接收 `handledCmds` 参数（默认空数组）
- [x] 3.3 更新 Lobby 服务导入共享 GatewayManager，传入 HANDLED_CMDS
- [x] 3.4 删除 Lobby 和 Room 各自的 gateway-manager.ts

## 4. InternalNodeManager 公共包

- [x] 4.1 创建 `packages/internal-node/src/index.ts`，定义 `InternalNodeConfig` 接口
- [x] 4.2 实现 InternalNodeManager 类：构造时为每个 config 创建 TcpClient + MessageRequester
- [x] 4.3 实现 response handler 注册：为每个 responseMsgType 注册 TcpClient handler，分发给 MessageRequester
- [x] 4.4 实现 `connectAll()`、`getRequester(nodeType)`、`disconnectAll()` 方法

## 5. Room 服务

- [x] 5.1 创建 `services/room/src/systems/random-value.ts` — RandomValueSystem 类（60s 定时 + 1~100 随机值）
- [x] 5.2 创建 `services/room/src/handlers/get-random-value.handler.ts` — TcpServer 上的 GET_RANDOM_VALUE_REQ handler
- [x] 5.3 创建 `services/room/src/index.ts` — 服务入口：TcpServer（内部端口）+ GatewayManager（Gateway 注册）
- [x] 5.4 创建 `services/room/start.sh` 和 `services/room/tsconfig.json`

## 6. Lobby 服务修改

- [x] 6.1 `index.ts` — 创建 InternalNodeManager（配置 room 节点 + GET_RANDOM_VALUE_RESP 响应类型）
- [x] 6.2 `handlers/index.ts` — HandlerDeps 增加 internalNodeManager，传入 multiply handler
- [x] 6.3 `handlers/multiply.handler.ts` — 改为 async，通过 requester 发 GET_RANDOM_VALUE_REQ，用返回值做乘法

## 7. 配置和部署

- [x] 7.1 `configs/dev.json` — 新增 room 配置段（nodeId: 201, internalPort: 9300, gateways），lobby 段新增 internalNodes
- [x] 7.2 `configs/dev-lobby2.json` — 同上
- [x] 7.3 `package.json` — 新增 `start:room` 脚本
- [x] 7.4 `scripts/deploy-local.sh` — Room 在 Gateway 之后、Lobby 之前启动
- [x] 7.5 `scripts/stop-local.sh` — 新增 room-1 停止
