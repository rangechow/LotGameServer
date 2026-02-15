## Why

随着业务发展，需要新增 Room 服务来承载房间相关的逻辑。Room 服务需要：
1. 定时生成随机值（1 分钟刷新），供其他服务调用
2. 注册到 Gateway 声明客户端协议 cmd（当前暂无，但框架就绪）
3. 通过独立的内部 TCP 端口暴露内部协议（GET_RANDOM_VALUE），供 Lobby 等服务直连调用
4. Lobby 的 MULTIPLY_REQ 需要从 Room 获取随机值进行乘法运算

同时，现有的 GatewayManager 在每个后端服务中重复实现，需要抽取为公共包复用。内部服务间 TCP 通信（TcpClient + MessageRequester）也需要一个通用管理器。

SystemMsgType 中的 cmd 值需要遵循 `0xSSTPNNNN` 布局，使用 game-shared 中的 `buildCmdBase()` 函数计算，而非硬编码十六进制字面量。

## What Changes

- 协议层新增 `GET_RANDOM_VALUE_REQ`/`GET_RANDOM_VALUE_RESP` 内部消息，cmd 值通过 `buildCmdBase(ServiceId.ROOM, ProtocolType.INTERNAL)` 计算
- 新增 `packages/internal-node/` 公共包：管理服务间内部 TCP 连接的 InternalNodeManager
- 新增 `packages/gateway-client/` 公共包：从 lobby/room 中抽取的共享 GatewayManager
- 新增 `services/room/` 服务：RandomValueSystem（定时随机值）、TcpServer（内部端口）、GatewayManager（客户端端口注册）
- Lobby 服务集成 InternalNodeManager，MULTIPLY_REQ handler 改为 async 从 Room 获取随机值
- TcpClient 新增 `writeRaw()` 方法，供 MessageRequester 发送预编码帧
- 配置文件新增 room 段和 lobby 的 internalNodes 配置
- 部署脚本新增 Room 服务启停

## Capabilities

### New Capabilities
- `room-service`: Room 后端服务，定时生成随机值、TcpServer 内部端口处理 GET_RANDOM_VALUE、Gateway 注册框架
- `internal-node-manager`: 通用内部节点 TCP 连接管理器，管理 TcpClient + MessageRequester 绑定
- `gateway-client`: 共享 GatewayManager 公共包，从各服务抽取的 Gateway 连接管理逻辑

### Modified Capabilities
- `proto-messages`: 新增 GetRandomValueRequest/Response protobuf 定义和 SystemMsgType 条目
- `network-module`: TcpClient 新增 `writeRaw()` 公开方法
- `lobby-service`: 集成 InternalNodeManager，multiply handler 改为 async 获取远程随机值
- `service-config`: 新增 room 配置段，lobby 配置段新增 internalNodes
- `build-deploy`: 部署脚本新增 Room 服务启停

## Impact

- **协议层**：新增 2 个内部消息类型，cmd 值遵循 0xSSTPNNNN 布局（SS=0x02, T=0x0）
- **网络模块**：TcpClient 新增 writeRaw 公开方法，不影响现有 API
- **Lobby 服务**：MULTIPLY_REQ 行为变更，从固定 ×100 改为 × Room 随机值
- **配置文件**：dev.json 和 dev-lobby2.json 新增 room 段和 lobby.internalNodes
- **部署**：新增 Room 服务进程，deploy-local.sh 启动顺序为 Gateway → Room → Lobby
