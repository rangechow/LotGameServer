## 1. 测试基础设施

- [x] 1.1 安装 vitest 依赖，创建 vitest.config.ts，在 package.json 添加 test 脚本

## 2. protocol 包测试

- [x] 2.1 编写 header 编解码往返测试
- [x] 2.2 编写 frame 编解码往返测试和分片数据测试
- [x] 2.3 编写 dispatcher 分发逻辑测试

## 3. timer 包测试

- [x] 3.1 编写 TimerManager delay/interval/cancel/clear 测试（使用 fake timers）

## 4. network 包测试

- [x] 4.1 编写 TcpServer 连接、消息分发测试（使用真实 loopback socket）
- [x] 4.2 编写 TcpClient 连接、断线重连测试

## 5. config 包测试

- [x] 5.1 编写 loadConfig schema 校验通过和失败测试

## 6. logger 包测试

- [x] 6.1 编写日志级别过滤和格式化输出测试

## 7. 验证

- [x] 7.1 运行 npm test 确认所有测试通过
