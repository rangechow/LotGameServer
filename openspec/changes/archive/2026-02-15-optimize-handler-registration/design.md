## Context

当前后端服务（lobby、room、gateway）的 handler 注册模式如下：

1. 每个 handler 文件导出一个 `registerXxxHandler(client, logger, ...)` 函数
2. `handlers/index.ts` 导出 `registerAllHandlers(client, deps)` 汇总调用
3. `index.ts` 遍历 gatewayClients，逐个调用注册函数
4. 客户端可见的 cmd 通过手动维护的 `HANDLED_CMDS` 数组传递给 GatewayManager

cmd 的 uint32 编码布局为 `0xSSTPNNNN`，其中 `T` 位已区分 client-server (T=1) 和 internal (T=0)。`@rangechow/game-protocol` 的 `cmd-utils.ts` 已提供 `isClientServer(cmd)` 函数。

## Goals / Non-Goals

**Goals:**

- handler 文件只导出纯 handler 函数，不关心 cmd 映射和注册细节
- system 依赖通过服务级 `service-context` 模块注入，handler 直接 import 使用
- cmd 与 handler 的关联集中在 `handlers/index.ts` 中完成
- 自动从已注册 handler 的 cmd 集合中提取客户端 cmd，无需手动维护列表
- 保持与现有 `MessageDispatcher` / `TcpClient.register` / `TcpServer.register` 的兼容性

**Non-Goals:**

- 不改变 `MessageDispatcher` 的底层 dispatch 机制
- 不改变 handler 内部的业务逻辑
- 不改变 gateway 侧的 `ServiceRegistry` 和路由逻辑
- 不引入装饰器或反射等高级模式

## Decisions

### Decision 1: Handler 依赖注入 — service-context 模块

**选择**: 每个服务在 `systems/` 目录下创建 `service-context.ts`，导出可变的 system 引用和 `initContext()` 函数。`index.ts` 在创建完所有 systems 后调用 `initContext()` 写入，handler 文件直接 import 使用。

```typescript
// systems/service-context.ts (lobby 示例)
import type { Logger } from '../../../../packages/logger/src';
import type { InternalNodeManager } from '../../../../packages/internal-node/src';

export let logger: Logger;
export let internalNodeManager: InternalNodeManager;

export function initContext(deps: {
  logger: Logger;
  internalNodeManager: InternalNodeManager;
}): void {
  logger = deps.logger;
  internalNodeManager = deps.internalNodeManager;
}
```

```typescript
// text.handler.ts
import { logger } from '../systems/service-context';
import { MsgType, encodeProto, decodeProto } from '../../../../packages/protocol/src';

export function textHandler(header, payload, ctx) {
  const msg = decodeProto<{ text: string }>('TextRequest', payload);
  logger.info(`Request from logicId=${header.logicId}: ${msg.text}`);
  const responseText = msg.text === 'hello' ? 'world' : msg.text;
  ctx.reply(MsgType.TEXT_RESP, encodeProto('TextResponse', { text: responseText }));
}
```

**理由**: handler 文件变成纯函数导出，无需工厂函数、无需接收任何依赖参数。依赖通过模块 import 获取，代码最简洁。`service-context.ts` 放在 `systems/` 中，因为它管理的就是 system 级别的引用，符合层间调用方向约束（handlers → systems）。

**替代方案**:
- 工厂函数闭包注入 — handler 需要导出工厂函数而非纯 handler，增加一层嵌套
- 扩展 HandlerContext 传入 — 需要修改公共包中的 HandlerContext 接口，影响面更大
- DI 容器 — 过于重量级

**约束**: `initContext()` MUST 在任何 handler 被调用之前执行。由于 handler 注册在 `index.ts` 中发生，而消息分发要等网络连接建立后才触发，时序上天然保证。

### Decision 2: Handler 文件只导出纯 handler 函数

**选择**: handler 文件导出标准签名的 handler 函数，不包含 cmd 信息，不包含注册逻辑。

```typescript
// text.handler.ts — 只导出 handler 函数
export function textHandler(header: Header, payload: Buffer, ctx: HandlerContext): void { ... }

// click.handler.ts
export function clickHandler(header: Header, payload: Buffer, ctx: HandlerContext): void { ... }
```

**理由**: handler 函数只关注"收到消息后怎么处理"，与哪个 cmd 触发、如何注册完全无关。职责单一，可测试性好。

### Decision 3: `handlers/index.ts` 关联 cmd 与 handler

**选择**: `handlers/index.ts` 负责将 cmd 与 handler 配对，返回 `HandlerDef[]`。

```typescript
// handlers/index.ts
import { textHandler } from './text.handler';
import { clickHandler } from './click.handler';
import { multiplyHandler } from './multiply.handler';
import { MsgType } from '../../../../packages/protocol/src';
import type { HandlerDef } from '../../../../packages/handler-registry/src';

export function createAllHandlers(): HandlerDef[] {
  return [
    { cmd: MsgType.TEXT_REQ, handler: textHandler },
    { cmd: MsgType.CLICK_COORDINATE_REQ, handler: clickHandler },
    { cmd: MsgType.MULTIPLY_REQ, handler: multiplyHandler },
  ];
}
```

**理由**: cmd 映射集中在一个文件中，一目了然。新增 handler 时只需：(1) 创建 handler 文件导出函数 (2) 在 index.ts 中加一行映射。`createAllHandlers()` 无参数，因为依赖已通过 service-context 解决。

### Decision 4: 自动提取客户端 cmd — 纯函数

**选择**: 提供一个纯函数 `extractClientCmds(handlers: HandlerDef[]): number[]`，从 handler 定义中筛选客户端 cmd。

```typescript
// handler-registry 包中
import { isClientServer } from '@rangechow/game-protocol';

export function extractClientCmds(handlers: HandlerDef[]): number[] {
  const cmds: number[] = [];
  for (const h of handlers) {
    if (isClientServer(h.cmd)) {
      cmds.push(h.cmd);
    }
  }
  return cmds;
}
```

**理由**: 不需要引入有状态的 class。数组 + 纯函数已足够。

### Decision 5: 注册流程重构 — `index.ts` 中统一调度

**选择**: `index.ts` 负责初始化 context、获取 handler 定义、提取客户端 cmd、批量注册。

Lobby `index.ts` 新流程：
```
1. 创建 systems (clientManager, internalNodeManager, ...)
2. initContext({ logger, internalNodeManager })
3. const handlers = createAllHandlers()     // 无参数
4. const clientCmds = extractClientCmds(handlers)
5. const gatewayManager = new GatewayManager(config, logger, clientCmds)
6. for (const client of gatewayManager.getClients()) {
     for (const h of handlers) client.register(h.cmd, h.handler)
     // 系统消息 (CLIENT_CONNECTED/DISCONNECTED) 仍直接注册
   }
```

**理由**: `index.ts` 作为启动入口，负责组装依赖和协调各模块，符合 service-directory-structure spec 中的职责定义。

### Decision 6: GatewayManager 保留 handledCmds 参数

**选择**: GatewayManager 构造函数保留 `handledCmds` 参数不变，由调用方传入 `extractClientCmds()` 的结果。

**理由**: GatewayManager 是共享包，它只需要知道"要注册哪些 cmd"，不需要知道 cmd 是怎么收集来的。保持其接口不变，变化局限在调用方。

### Decision 7: handler-registry 放置位置 — `packages/handler-registry/`

**选择**: 在 `packages/handler-registry/src/` 下创建新包，导出 `HandlerDef` 类型和 `extractClientCmds` 函数。

**理由**: 多个服务（lobby、room、gateway）都需要使用 `HandlerDef` 类型和提取函数，放在 packages 中共享。包内容极简，只有类型定义和一个纯函数。

### Decision 8: service-context 各服务独立，不共享

**选择**: 每个服务有自己的 `systems/service-context.ts`，内容按需定义。不抽取为公共包。

**理由**: 各服务的 system 组合不同（lobby 有 clientManager + internalNodeManager，room 有 randomValueSystem，gateway 有 registry + downlinkRouter 等），没有可复用的结构。`service-context.ts` 本质是服务私有的全局状态，放在服务内部。

## Risks / Trade-offs

- **[模块级可变状态]** `service-context.ts` 使用 `export let` 导出可变引用 → 这是有意的设计选择。风险通过以下方式缓解：(1) `initContext()` 仅在 `index.ts` 启动时调用一次；(2) handler 在网络连接建立后才被调用，时序上保证 context 已初始化；(3) 作用域限制在单个服务进程内
- **[Breaking Change]** 所有 handler 文件需要同步修改 → 变更量可控（当前仅 4 个 handler 文件 + 2 个 index.ts），一次性完成
- **[隐式依赖]** handler 通过 import 获取依赖而非显式参数 → 依赖关系体现在 import 语句中，仍可追踪。`service-context.ts` 作为单一入口点，比散落各处的参数传递更容易管理
- **[Gateway handler 特殊性]** gateway 的 service-register handler 依赖多个 system（registry、downlinkRouter、peerNodeIds 等）→ 同样通过 service-context 注入，模式统一
