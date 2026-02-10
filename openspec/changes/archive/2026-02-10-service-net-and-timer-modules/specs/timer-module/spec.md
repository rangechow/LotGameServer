## ADDED Requirements

### Requirement: TimerManager 管理定时器生命周期
定时器模块 MUST 提供 TimerManager 类，统一管理所有定时器的创建、取消和清理。

#### Scenario: 创建 TimerManager
- **WHEN** 实例化 `new TimerManager()`
- **THEN** SHALL 创建空的定时器管理器，初始 size 为 0

### Requirement: 一次性延迟定时器
TimerManager MUST 支持创建一次性延迟定时器，到期后执行回调并自动清理。

#### Scenario: 添加延迟定时器
- **WHEN** 调用 `manager.addDelay(delayMs, callback)`
- **THEN** SHALL 返回 TimerId，在 delayMs 毫秒后执行 callback

#### Scenario: 延迟定时器到期
- **WHEN** 延迟定时器到期并执行回调
- **THEN** SHALL 自动从管理器中移除该定时器，size 减 1

### Requirement: 周期性重复定时器
TimerManager MUST 支持创建周期性重复定时器，按固定间隔持续执行回调。

#### Scenario: 添加周期定时器
- **WHEN** 调用 `manager.addInterval(intervalMs, callback)`
- **THEN** SHALL 返回 TimerId，每隔 intervalMs 毫秒执行一次 callback

#### Scenario: 周期定时器持续执行
- **WHEN** 周期定时器触发
- **THEN** SHALL 执行回调，定时器保留在管理器中继续运行

### Requirement: 取消单个定时器
TimerManager MUST 支持按 ID 取消单个定时器。

#### Scenario: 取消已存在的定时器
- **WHEN** 调用 `manager.cancel(timerId)` 且该 ID 存在
- **THEN** SHALL 取消该定时器，返回 true，size 减 1

#### Scenario: 取消不存在的定时器
- **WHEN** 调用 `manager.cancel(timerId)` 且该 ID 不存在
- **THEN** SHALL 返回 false，不抛出异常

### Requirement: 清理所有定时器
TimerManager MUST 支持一次性清理所有活跃定时器，防止泄漏。

#### Scenario: 清理全部
- **WHEN** 调用 `manager.clear()`
- **THEN** SHALL 取消所有活跃定时器，size 变为 0

### Requirement: 查询活跃定时器数量
TimerManager MUST 提供 size 属性查询当前活跃定时器数量。

#### Scenario: 查询 size
- **WHEN** 读取 `manager.size`
- **THEN** SHALL 返回当前活跃定时器的数量
