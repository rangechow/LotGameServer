## MODIFIED Requirements

### Requirement: ClientConnection system 管理客户端连接

ClientConnection SHALL 作为 Gateway 的服务级单例 system，封装所有客户端连接管理逻辑：

- logicId 分配（自增 bigint）
- connectionId ↔ logicId 双向映射
- **会话状态管理（SessionState）**
- 客户端连接/断开事件处理
- 广播客户端生命周期事件（CLIENT_CONNECTED / CLIENT_DISCONNECTED）到所有后端服务
- 提供 connId↔logicId 查询方法
- **提供会话状态查询和更新方法**

#### Scenario: 客户端连接时分配 logicId 和初始化状态
- **WHEN** 新 WebSocket 客户端连接
- **THEN** SHALL 分配一个自增 logicId
- **AND** SHALL 建立 connectionId ↔ logicId 双向映射
- **AND** SHALL 创建 ClientSession，state 初始化为 Authenticated（开发期跳过鉴权）

#### Scenario: 客户端断开时清理映射和定时器
- **WHEN** WebSocket 客户端断开
- **THEN** SHALL 从双向映射中移除该客户端
- **AND** SHALL 清理该 session 的断开定时器（如有）
- **AND** SHALL 设置 state 为 Disconnected

#### Scenario: 查询会话状态
- **WHEN** 调用 `getSession(logicId)`
- **THEN** SHALL 返回对应的 ClientSession（含 state），若不存在返回 undefined

#### Scenario: 更新会话状态
- **WHEN** 调用 `updateSessionState(logicId, newState)`
- **THEN** 对应 session 的 state SHALL 更新为 newState
