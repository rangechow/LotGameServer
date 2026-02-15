### Requirement: 四层目录结构约定

所有服务 SHALL 采用 handlers / systems / models / components 四层目录结构组织代码（按需裁剪）：

```
services/<service>/src/
├── index.ts              # 启动入口
├── handlers/             # 协议/消息处理入口
├── systems/              # 服务级单例子系统
├── models/               # 数据结构定义
└── components/           # per-player/per-instance 组件（预留）
```

不是每个服务都需要全部四层。不处理协议消息的服务可以没有 handlers/；没有复杂数据模型的服务可以没有 models/。但 systems/ 和 index.ts 是每个服务必须的。

#### Scenario: 必要目录存在
- **WHEN** 检查任何服务的 `src/` 目录
- **THEN** SHALL 包含 `index.ts` 启动入口文件
- **AND** SHALL 包含 `systems/` 子目录

#### Scenario: 可选目录按需存在
- **WHEN** 服务处理协议消息
- **THEN** SHALL 包含 `handlers/` 子目录

### Requirement: 层间调用方向约束

各层之间的依赖关系 SHALL 遵循单向调用规则：

- `index.ts` → `systems`（创建和启动）
- `handlers` → `systems`（调用业务方法）
- `handlers` → `models`（类型引用）
- `systems` → `models`（创建和管理实例）
- `systems` → `systems`（单向依赖，通过 index.ts 注入）

以下调用方向 SHALL NOT 出现：
- `systems` → `handlers`
- `models` → `systems`
- `models` → `handlers`
- `handlers` 之间互相调用

#### Scenario: handler 依赖 system 而非反向
- **WHEN** handler 文件中存在 import 语句
- **THEN** SHALL 只 import 来自 `systems/`、`models/` 或外部 packages 的模块
- **AND** SHALL NOT import 来自其他 `handlers/` 文件的模块

#### Scenario: system 不依赖 handler
- **WHEN** system 文件中存在 import 语句
- **THEN** SHALL NOT import 来自 `handlers/` 的模块

#### Scenario: model 不依赖 system 或 handler
- **WHEN** model 文件中存在 import 语句
- **THEN** SHALL NOT import 来自 `systems/` 或 `handlers/` 的模块

### Requirement: Handler 文件约定

每个业务消息类型 SHALL 有独立的 handler 文件，文件名格式为 `<name>.handler.ts`。handler 文件 SHALL 导出一个纯 handler 函数，签名为 `(header: Header, payload: Buffer, ctx: HandlerContext) => Promise<void> | void`。handler 函数的职责仅限于：解包请求参数、调用 system 方法、组装并发送响应。handler 函数通过 import `systems/service-context` 获取 system 依赖。

对于有多个 handler 的服务，`handlers/index.ts` SHALL 导出一个 `createAllHandlers()` 函数，返回 `HandlerDef[]` 数组，将 cmd 与 handler 函数配对。该函数 SHALL 无参数（依赖通过 service-context 模块解决）。

#### Scenario: handler 文件结构
- **WHEN** 新增一个业务消息处理
- **THEN** SHALL 在 `handlers/` 目录下创建 `<name>.handler.ts` 文件
- **AND** SHALL 导出一个纯 handler 函数
- **AND** 该函数 SHALL 通过 import `systems/service-context` 获取所需的 system 依赖

#### Scenario: 统一注册入口
- **WHEN** 服务有多个 handler 文件
- **THEN** SHALL 在 `handlers/index.ts` 中导出 `createAllHandlers()` 函数
- **AND** 该函数 SHALL 返回 `HandlerDef[]` 数组，将 cmd 与 handler 配对
- **AND** 该函数 SHALL 无参数

### Requirement: service-context 模块约定

每个服务 SHALL 在 `systems/service-context.ts` 中定义服务上下文，作为 handler 获取 system 依赖的标准方式。该模块 SHALL 导出一个 `initContext(deps)` 函数，以及该服务的各个 system 引用（如 logger、registry 等）。

#### Scenario: service-context 模块结构
- **WHEN** 检查服务的 `systems/service-context.ts` 文件
- **THEN** SHALL 导出该服务所需的各个 system 引用
- **AND** SHALL 导出 `initContext(deps)` 函数用于初始化

#### Scenario: handler 获取依赖
- **WHEN** handler 需要访问 system 实例（如 logger、registry）
- **THEN** SHALL 通过 `import { xxx } from '../systems/service-context'` 获取
- **AND** SHALL NOT 通过函数参数传入

#### Scenario: index.ts 初始化顺序
- **WHEN** 服务启动
- **THEN** SHALL 在创建完所有 systems 后调用 `initContext()`
- **AND** SHALL 在调用 `createAllHandlers()` 之前完成初始化

### Requirement: System 采用 class 实例化

每个 system SHALL 导出一个 class，由 `index.ts` 实例化并注入依赖。System SHALL NOT 在模块顶层产生副作用。

#### Scenario: system class 实例化
- **WHEN** 服务启动
- **THEN** `index.ts` SHALL 实例化各 system class，通过构造函数注入 config、logger 等依赖

#### Scenario: system 无模块级副作用
- **WHEN** import 一个 system 模块
- **THEN** SHALL NOT 执行任何副作用（如创建连接、读取配置、修改全局状态）

### Requirement: 启动入口职责

`index.ts` SHALL 精简为启动入口，职责限于：
1. 加载配置
2. 初始化 logger
3. 实例化各 system
4. 注册 handler（如有）
5. 启动服务
6. 安装生命周期管理

#### Scenario: index.ts 不包含业务逻辑
- **WHEN** 检查 `index.ts` 文件
- **THEN** SHALL NOT 包含消息解包/编码逻辑
- **AND** SHALL NOT 包含业务规则
- **AND** SHALL NOT 直接维护业务状态数据结构（如 Map、Set）
