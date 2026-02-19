# 玩家在线状态管理优化

## 概述
优化玩家上线/下线的状态管理逻辑，确保玩家数据持久化且正确反映在线状态。

## 问题背景
1. 原有实现中，玩家下线时会从数据库删除玩家记录
2. 玩家上线时直接创建新记录，无法保留历史数据
3. 缺少从数据库加载已存在玩家的逻辑

## 解决方案

### 1. 玩家下线不删除记录
- 将 `gatewayNodeId` 设置为 0 表示离线
- 保留玩家数据用于下次登录

### 2. 玩家上线先加载数据库
- 先从数据库查询是否存在玩家记录
- 存在：更新 `gatewayNodeId` 为当前网关ID
- 不存在：创建新玩家记录

### 3. Player 类新增方法
- `isOnline()`: 判断玩家是否在线
- `setOffline()`: 创建离线版本的 Player 实例

## 修改文件
- `services/lobby/src/models/player.ts`: 新增 `isOnline()` 和 `setOffline()` 方法
- `services/lobby/src/systems/client-manager.ts`: 
  - `addClient()` 改为异步，先加载再更新/创建
  - `removeClient()` 改为设置离线状态而非删除
  - 新增 `loadPlayer()` 私有方法
  - 将 `deletePlayer()` 替换为 `setPlayerOffline()`

## 数据状态定义
- `gatewayNodeId > 0`: 玩家在线，值为所连接的网关节点ID
- `gatewayNodeId = 0`: 玩家离线

## 日志输出
所有操作添加 debug 级别日志，便于调试：
- 玩家上线（新玩家/重新上线）
- 玩家下线
- 数据库加载/写入操作
