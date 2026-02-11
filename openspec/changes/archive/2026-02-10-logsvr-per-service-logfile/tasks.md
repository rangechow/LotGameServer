## 1. 实现

- [x] 1.1 修改 `services/logsvr/src/index.ts`：文件命名从 `app-{YYYY-MM-DD}.log` 改为 `{processName}-{YYYYMMDDHH}.log`，支持多 WriteStream 管理和小时轮转

## 2. 验证

- [x] 2.1 TypeScript 编译通过，部署并运行 test-client，验证日志按服务名分文件生成
