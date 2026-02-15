## ADDED Requirements

### Requirement: Lifecycle 注册退出钩子
Lifecycle 模块 MUST 提供 `onShutdown(name, fn)` 方法，允许服务注册异步退出钩子。每个钩子包含名称（用于日志标识）和一个返回 `void | Promise<void>` 的回调函数。

#### Scenario: 注册单个退出钩子
- **WHEN** 服务调用 `lifecycle.onShutdown('tcp-server', fn)`
- **THEN** 该钩子 SHALL 被记录，在退出流程中被调用

#### Scenario: 注册多个退出钩子
- **WHEN** 服务依次注册多个退出钩子
- **THEN** 所有钩子 SHALL 被记录，退出时按注册逆序执行

### Requirement: Lifecycle 安装信号处理
Lifecycle 模块 MUST 提供 `install()` 方法，注册 `SIGTERM` 和 `SIGINT` 信号处理器。收到信号后触发优雅退出流程。

#### Scenario: 收到 SIGTERM 信号
- **WHEN** 进程收到 SIGTERM 信号
- **THEN** SHALL 触发优雅退出流程，按逆序执行所有已注册的退出钩子，全部完成后以退出码 0 退出

#### Scenario: 收到 SIGINT 信号
- **WHEN** 进程收到 SIGINT 信号
- **THEN** SHALL 触发与 SIGTERM 相同的优雅退出流程

### Requirement: Lifecycle 退出钩子按逆序执行
优雅退出流程 MUST 按钩子注册的逆序依次执行所有退出钩子，确保先注册的基础设施最后关闭。

#### Scenario: 逆序执行
- **WHEN** 服务依次注册钩子 A、B、C 后触发退出
- **THEN** SHALL 按 C → B → A 的顺序依次执行

#### Scenario: 钩子执行失败不阻断后续
- **WHEN** 钩子 C 执行时抛出异常
- **THEN** SHALL 记录错误日志，继续执行钩子 B 和 A

### Requirement: Lifecycle 退出超时保护
优雅退出流程 MUST 设置超时保护。退出流程开始时启动计时器，超时后强制调用 `process.exit(1)` 终止进程。

#### Scenario: 退出钩子在超时前完成
- **WHEN** 所有退出钩子在超时时间内执行完毕
- **THEN** SHALL 正常退出，不触发强制终止

#### Scenario: 退出钩子超时
- **WHEN** 退出钩子执行时间超过配置的超时时间
- **THEN** SHALL 记录超时警告日志，调用 `process.exit(1)` 强制退出

#### Scenario: 超时时间可配置
- **WHEN** 创建 Lifecycle 实例时传入 `timeoutMs` 参数
- **THEN** SHALL 使用该值作为退出超时时间

#### Scenario: 未指定超时时间
- **WHEN** 创建 Lifecycle 实例时未传入 `timeoutMs`
- **THEN** SHALL 使用默认值 5000ms

### Requirement: Lifecycle 捕获未处理异常
Lifecycle 模块 MUST 在 `install()` 时注册 `uncaughtException` 和 `unhandledRejection` 处理器。捕获后记录错误日志并触发优雅退出流程，退出码为 1。

#### Scenario: 未捕获异常
- **WHEN** 进程发生 uncaughtException
- **THEN** SHALL 记录 error 级别日志（包含异常信息和堆栈），然后触发优雅退出流程，以退出码 1 退出

#### Scenario: 未处理的 Promise 拒绝
- **WHEN** 进程发生 unhandledRejection
- **THEN** SHALL 记录 error 级别日志（包含拒绝原因），然后触发优雅退出流程，以退出码 1 退出

### Requirement: Lifecycle 重复信号强制退出
当优雅退出流程已在进行中时，再次收到 SIGTERM 或 SIGINT MUST 立即调用 `process.exit(1)` 强制退出。

#### Scenario: 退出进行中再次收到信号
- **WHEN** 优雅退出流程已在执行，进程再次收到 SIGTERM 或 SIGINT
- **THEN** SHALL 记录日志后立即调用 `process.exit(1)`

### Requirement: Lifecycle 退出流程幂等
优雅退出流程 MUST 保证幂等性——即使被多次触发（如 SIGTERM 和 uncaughtException 同时发生），退出钩子只执行一次。

#### Scenario: 同时触发多次退出
- **WHEN** SIGTERM 和 uncaughtException 几乎同时发生
- **THEN** SHALL 只执行一次退出钩子序列，第二次触发被忽略（或触发强制退出）

### Requirement: Lifecycle 退出日志
Lifecycle MUST 在退出流程的关键节点记录日志：开始退出、每个钩子执行、钩子失败、退出完成。

#### Scenario: 正常退出日志
- **WHEN** 优雅退出流程正常完成
- **THEN** SHALL 记录以下日志：收到信号/异常 → 开始执行退出钩子 → 各钩子完成 → 退出完成

#### Scenario: 异常退出日志
- **WHEN** 某个钩子执行失败
- **THEN** SHALL 记录该钩子的错误信息，包含钩子名称和异常详情
