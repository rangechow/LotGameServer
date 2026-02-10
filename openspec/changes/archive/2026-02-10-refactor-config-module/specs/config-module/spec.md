## ADDED Requirements

### Requirement: 公共配置模块提供 zod schema 校验的加载函数
`packages/config/` MUST 提供 `loadConfig<T>(schema: ZodType<T>): T` 泛型函数，读取环境配置文件并使用传入的 zod schema 进行运行时校验。

#### Scenario: 使用 schema 加载并校验配置
- **WHEN** 服务调用 `loadConfig(mySchema)`
- **THEN** SHALL 读取对应环境的 JSON 配置文件，使用 schema 校验，返回强类型配置对象

#### Scenario: schema 校验失败
- **WHEN** 配置文件内容不符合传入的 zod schema
- **THEN** SHALL 抛出 `ConfigError` 异常，包含详细的校验错误信息

### Requirement: 配置模块按环境加载配置文件
`packages/config/` MUST 根据 `NODE_ENV` 环境变量确定配置文件路径。

#### Scenario: 开发环境
- **WHEN** `NODE_ENV=development` 或未设置
- **THEN** SHALL 加载 `configs/dev.json`

#### Scenario: 生产环境
- **WHEN** `NODE_ENV=production`
- **THEN** SHALL 加载 `configs/prod.json`

### Requirement: 配置文件缺失抛出异常
配置模块 MUST 在配置文件不存在时抛出 `ConfigError` 异常，而非直接退出进程。

#### Scenario: 配置文件不存在
- **WHEN** 对应环境的配置文件不存在
- **THEN** SHALL 抛出 `ConfigError`，消息中包含缺失的文件路径

### Requirement: ConfigError 错误类型
配置模块 MUST 导出 `ConfigError` 类，继承 `Error`，用于标识配置相关错误。

#### Scenario: 捕获配置错误
- **WHEN** 调用方使用 try/catch 捕获 `ConfigError`
- **THEN** SHALL 能通过 `instanceof ConfigError` 判断并获取详细错误信息
