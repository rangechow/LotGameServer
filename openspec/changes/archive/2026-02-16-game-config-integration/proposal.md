## Why

后端业务服务（lobby、room）需要在启动时加载游戏配置表，以供运行时零延迟地使用配置数据。通过在启动流程中调用 `preloadAll()` 预加载所有配置到缓存。

## What Changes

- `package.json`：新增 `@rangechow/game-config` 依赖
- `tsconfig.json`：新增 `@rangechow/game-config` 路径映射
- `services/lobby/src/index.ts`：在 logger 初始化后调用 `preloadAll()` 预加载游戏配置表
- `services/room/src/index.ts`：在 logger 初始化后调用 `preloadAll()` 预加载游戏配置表

## Impact

- lobby 和 room 启动时自动预加载所有游戏配置表
- gateway、logsvr、perfsvr 为基础设施服务，不需要游戏配置表，不受影响
- 预加载完成后，业务代码中 `useXxxConf()` 直接命中缓存，零延迟
