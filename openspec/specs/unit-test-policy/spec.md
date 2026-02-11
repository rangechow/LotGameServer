# unit-test-policy Specification

## Purpose
TBD - created by archiving change add-unit-tests. Update Purpose after archive.
## Requirements
### Requirement: 测试框架基础设施
项目 MUST 使用 vitest 作为单元测试框架，在 package.json 中提供 `test` 脚本。

#### Scenario: 运行全量测试
- **WHEN** 执行 `npm test`
- **THEN** SHALL 运行所有 packages 下的单元测试并输出结果

#### Scenario: vitest 配置
- **WHEN** 项目根目录存在 `vitest.config.ts`
- **THEN** SHALL 配置测试文件匹配 `packages/**/src/__tests__/**/*.test.ts`

### Requirement: 测试目录约定
每个 package MUST 将测试文件放在 `src/__tests__/` 目录下，文件名以 `.test.ts` 结尾。

#### Scenario: 测试文件位置
- **WHEN** 为 `packages/timer` 编写单元测试
- **THEN** SHALL 创建 `packages/timer/src/__tests__/timer-manager.test.ts`

### Requirement: 新模块必须附带单元测试
所有新增的 package 模块 MUST 在提交时附带对应的单元测试文件，覆盖核心导出功能。

#### Scenario: 新模块缺少测试
- **WHEN** 新增一个 package 模块但没有 `__tests__/` 目录
- **THEN** SHALL 视为不完整，需补充测试后方可合入

#### Scenario: 新模块包含测试
- **WHEN** 新增 `packages/foo` 模块
- **THEN** SHALL 包含 `packages/foo/src/__tests__/` 下的测试文件，覆盖模块核心功能

### Requirement: protocol 包单元测试
packages/protocol MUST 包含 header 编解码、frame 编解码、dispatcher 分发逻辑的单元测试。

#### Scenario: header 编解码往返
- **WHEN** 使用 encodeHeader 编码一个 Header 对象
- **THEN** SHALL 使用 decodeHeader 解码后得到相同的字段值

#### Scenario: frame 编解码往返
- **WHEN** 使用 encodeFrame 编码 header + payload
- **THEN** SHALL 通过 FrameDecoder 解码后得到相同的 header 和 payload

#### Scenario: FrameDecoder 处理分片数据
- **WHEN** 将一个完整 frame 分为多次 push 喂入 FrameDecoder
- **THEN** SHALL 正确拼接并输出完整帧

#### Scenario: dispatcher 分发消息
- **WHEN** 注册 handler 后 dispatch 对应 msgType
- **THEN** SHALL 调用已注册的 handler

### Requirement: timer 包单元测试
packages/timer MUST 包含 TimerManager 的 delay、interval、cancel、clear 功能测试。

#### Scenario: delay 回调触发
- **WHEN** addDelay 后经过指定时间
- **THEN** SHALL 触发回调且仅触发一次

#### Scenario: interval 回调触发
- **WHEN** addInterval 后经过多个周期
- **THEN** SHALL 每个周期触发一次回调

#### Scenario: cancel 取消定时器
- **WHEN** cancel 一个尚未触发的 delay
- **THEN** SHALL 不触发回调，size 减少

#### Scenario: clear 清除所有定时器
- **WHEN** 添加多个定时器后 clear
- **THEN** SHALL 清除所有定时器，size 为 0

### Requirement: network 包单元测试
packages/network MUST 包含 TcpServer 和 TcpClient 的基本连接和消息收发测试。

#### Scenario: TcpServer 接受连接
- **WHEN** TcpServer 启动后有客户端连接
- **THEN** SHALL 触发 onConnect 回调并分配 peerId

#### Scenario: TcpServer 收到消息触发 handler
- **WHEN** 客户端发送一个注册过 msgType 的 frame
- **THEN** SHALL 调用对应的 handler

#### Scenario: TcpClient 自动重连
- **WHEN** TcpClient 连接断开且未调用 disconnect()
- **THEN** SHALL 自动尝试重连

### Requirement: config 包单元测试
packages/config MUST 包含 loadConfig 的 schema 校验测试。

#### Scenario: 合法配置通过校验
- **WHEN** 提供符合 schema 的配置对象
- **THEN** SHALL 返回校验后的配置

#### Scenario: 非法配置抛出错误
- **WHEN** 提供不符合 schema 的配置
- **THEN** SHALL 抛出校验错误

### Requirement: logger 包单元测试
packages/logger MUST 包含日志级别过滤和格式化的测试。

#### Scenario: 级别过滤
- **WHEN** Logger 级别设为 warn，调用 info()
- **THEN** SHALL 不产生输出

#### Scenario: 高级别通过
- **WHEN** Logger 级别设为 warn，调用 error()
- **THEN** SHALL 产生格式化输出

