## 1. 依赖配置

- [x] 1.1 `package.json` 添加 `@rangechow/game-config` 依赖
- [x] 1.2 `tsconfig.json` 添加 `@rangechow/game-config` 路径映射

## 2. lobby 服务集成

- [x] 2.1 导入 `preloadAll` from `@rangechow/game-config`
- [x] 2.2 在 logger 初始化后调用 `preloadAll()` 并记录日志

## 3. room 服务集成

- [x] 3.1 导入 `preloadAll` from `@rangechow/game-config`
- [x] 3.2 在 logger 初始化后调用 `preloadAll()` 并记录日志

## 4. 验证

- [x] 4.1 `tsc --noEmit` 编译通过
