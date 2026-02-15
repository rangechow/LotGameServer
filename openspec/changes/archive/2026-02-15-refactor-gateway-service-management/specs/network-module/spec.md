## MODIFIED Requirements

### Requirement: TcpServer 监听端口并管理多个 peer 连接
网络模块 MUST 提供 TcpServer 类，监听指定端口，自动管理多个 peer 连接的生命周期。TcpServer 使用 44 字节 Header 协议。

#### Scenario: 启动监听
- **WHEN** 调用 `server.start()`
- **THEN** SHALL 在配置的 port 上监听 TCP 连接

#### Scenario: 接受新连接
- **WHEN** 远端 TCP 连接建立
- **THEN** SHALL 分配 peerId（`address:port` 格式），创建该 peer 的 FrameDecoder（44 字节 Header），触发 onConnect 回调

#### Scenario: 连接断开清理
- **WHEN** peer TCP 连接关闭
- **THEN** SHALL 从 peer 映射中移除该连接，触发 onDisconnect 回调

#### Scenario: 停止服务器
- **WHEN** 调用 `server.stop()`
- **THEN** SHALL 关闭监听 socket，断开所有 peer 连接

### Requirement: TcpServer 自动帧解码和消息分发
TcpServer MUST 为每个 peer 创建独立的 FrameDecoder，收到完整帧后通过共享的 Dispatcher 自动分发。

#### Scenario: 收到 peer 数据
- **WHEN** 某个 peer 的 socket 收到 TCP 数据
- **THEN** SHALL 通过该 peer 的 FrameDecoder 解码（44 字节 Header），完整帧交给 Dispatcher 分发

#### Scenario: 帧解码错误
- **WHEN** FrameDecoder 报告解码错误
- **THEN** SHALL 记录错误日志并断开该 peer 连接

### Requirement: TcpClient 连接远端并自动重连
网络模块 MUST 提供 TcpClient 类，连接远端 TCP 服务，断线时自动指数退避重连。TcpClient 使用 44 字节 Header 协议。

#### Scenario: 发起连接
- **WHEN** 调用 `client.connect()`
- **THEN** SHALL 连接到配置的 host:port

#### Scenario: 连接成功
- **WHEN** TCP 连接建立成功
- **THEN** SHALL 重置重连延迟，触发 onConnect 回调

#### Scenario: 连接断开自动重连
- **WHEN** TCP 连接断开
- **THEN** SHALL 触发 onDisconnect 回调，等待指数退避延迟后自动重连（初始 1s，最大 30s，可配置）

#### Scenario: 主动断开
- **WHEN** 调用 `client.disconnect()`
- **THEN** SHALL 断开连接，不触发自动重连

### Requirement: TcpClient 自动帧解码和消息分发
TcpClient MUST 创建 FrameDecoder 和 Dispatcher，收到完整帧后自动分发到已注册的 handler。

#### Scenario: 收到服务端数据
- **WHEN** socket 收到 TCP 数据
- **THEN** SHALL 通过 FrameDecoder 解码（44 字节 Header），完整帧交给 Dispatcher 分发
