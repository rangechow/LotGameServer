## Why

当前 Gateway 主动连接 Lobby（硬编码地址），消息路由按 msgType 逐条手写 handler，仅支持单一后端服务类型。随着业务发展需要接入多种后端服务（battle、chat 等），且每种服务会有多实例部署，现有架构无法支撑动态服务发现、多服务路由和负载均衡。需要反转连接方向，由后端服务主动注册到 Gateway，并建立基于 cmd 的动态路由和一致性哈希负载均衡机制。

## What Changes

- **BREAKING** 内部协议 Header 从 38 字节重构为 44 字节：version 升级为 2，`msgType` 从 uint16 扩展为 uint32（与 WsMsgCmd 统一），新增 `srcId`/`destId`（各 uint16）用于节点间寻址
- **BREAKING** 连接方向反转：Gateway 新增内部 TCP Server 端口，后端服务（lobby 等）改为 TcpClient 主动连接 Gateway
- **BREAKING** Gateway 不再硬编码消息转发逻辑，改为根据 cmd→serviceType 动态路由表转发
- 新增服务注册协议：后端服务连接 Gateway 后发送注册请求（serviceType、serviceId、cmds[]），Gateway 返回注册结果及自身 nodeId
- 新增一致性哈希负载均衡：同类型服务多实例时，以 logicId 为 key 选择后端实例，保证会话亲和性
- 后端服务通过静态配置连接多个 Gateway 实例，每个 Gateway 独立维护注册表
- 配置文件结构调整：Gateway 新增 `internalPort` 和 `nodeId`；Lobby 移除 TCP Server 配置，新增 Gateway 地址列表和自身 serviceId/serviceType/nodeId

## Capabilities

### New Capabilities
- `service-registry`: Gateway 侧的服务注册表管理，包括注册/注销、cmd 路由表构建、服务实例池维护
- `consistent-hash-lb`: 一致性哈希负载均衡算法，支持虚拟节点、实例增减时最小迁移

### Modified Capabilities
- `binary-protocol`: Header 从 38 字节扩展为 44 字节，version 升级为 2，msgType 扩展为 uint32，新增 srcId/destId 字段
- `gateway-service`: 从 TcpClient 连接 lobby 改为 TcpServer 接受后端服务连接；移除硬编码消息转发，改为动态路由；新增服务注册处理和负载均衡选路
- `lobby-service`: 从 TcpServer 改为 TcpClient 主动连接 Gateway；启动时发送注册请求上报 serviceType/serviceId/cmds；维护 gatewayNodeId→connection 映射用于定向回包
- `network-module`: TcpClient/TcpServer 适配新的 44 字节 Header；TcpClient 支持连接多个目标地址
- `service-config`: 配置结构调整，Gateway 段新增 internalPort/nodeId，Lobby 段改为 gateways 地址列表和 nodeId/serviceType/serviceId
- `message-framework`: HandlerContext 适配新 Header（srcId/destId），reply 时自动交换 srcId/destId

## Impact

- **协议层**：所有使用内部协议的组件需要适配新的 44 字节 Header，这是不兼容变更
- **Gateway 服务**：核心逻辑重写，从固定转发改为注册表驱动的动态路由
- **Lobby 服务**：连接角色反转，从被动监听改为主动连接 + 注册
- **网络模块**：TcpClient 需支持多目标连接；TcpServer/TcpClient 适配新 Header
- **配置文件**：`configs/dev.json` 结构变更
- **测试**：现有协议相关单元测试需要全部更新
- **部署**：需要先升级所有服务，不支持滚动升级（协议不兼容）
