## ADDED Requirements

### Requirement: 测试客户端验证端到端链路
`scripts/test-client.ts` MUST 连接 Gateway WebSocket，发送 `hello`，验证收到 `world`。

#### Scenario: 发送 hello 收到 world
- **WHEN** 测试客户端连接 Gateway 并发送 `hello`
- **THEN** SHALL 收到 Lobby 回复的 `world`，输出测试通过信息并以退出码 0 退出

#### Scenario: 收到非预期响应
- **WHEN** 测试客户端收到的响应不是 `world`
- **THEN** SHALL 输出测试失败信息并以非零退出码退出

#### Scenario: 连接超时
- **WHEN** 测试客户端无法连接到 Gateway
- **THEN** SHALL 输出连接失败信息并以非零退出码退出
