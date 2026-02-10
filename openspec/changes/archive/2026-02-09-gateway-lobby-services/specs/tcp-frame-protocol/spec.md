## ADDED Requirements

### Requirement: 帧格式定义
TCP 帧 MUST 采用 4 字节大端序（Big-Endian）长度前缀 + UTF-8 text payload 格式。

```
+----------------+-------------------+
| Length (4 bytes)|  Payload (text)   |
+----------------+-------------------+
```

- Length 表示 payload 的字节长度，不含自身 4 字节
- 字节序 MUST 为 Big-Endian

#### Scenario: 编码一帧数据
- **WHEN** 需要发送 payload 为 `"hello"` 的帧
- **THEN** SHALL 输出 `[0x00, 0x00, 0x00, 0x05]` + `"hello"` 的 UTF-8 字节

#### Scenario: 解码一帧数据
- **WHEN** 从 TCP 流中读取到 4 字节长度头 `[0x00, 0x00, 0x00, 0x05]` 和 5 字节 payload
- **THEN** SHALL 解码出 payload 字符串 `"hello"`

### Requirement: 帧最大长度限制
单帧 payload MUST 不超过 16MB（16,777,216 字节）。

#### Scenario: 超大帧拒绝
- **WHEN** 收到长度头指示 payload 超过 16MB
- **THEN** SHALL 断开该 TCP 连接并记录错误日志

### Requirement: TCP 流粘包拆包处理
编解码器 MUST 正确处理 TCP 流的粘包和拆包情况。

#### Scenario: 粘包处理
- **WHEN** TCP 一次 data 事件中包含多个完整帧
- **THEN** SHALL 依次解码出每一帧，逐个回调

#### Scenario: 拆包处理
- **WHEN** TCP 一次 data 事件中仅包含帧的部分数据
- **THEN** SHALL 缓存已收到的数据，等待后续数据到达后拼接解码

#### Scenario: 跨多次 data 事件的帧
- **WHEN** 一帧数据分散在多次 TCP data 事件中到达
- **THEN** SHALL 正确拼接并解码出完整帧

### Requirement: 消息封装格式
帧的 text payload MUST 使用 JSON 格式封装服务间消息。

消息结构：
```json
{
  "connId": "<string>",
  "type": "request" | "response" | "push" | "system",
  "data": "<string>"
}
```

- `connId` MUST 为非空字符串
- `type` MUST 为以下之一：`request`、`response`、`push`、`system`
- `data` MUST 为字符串

#### Scenario: 有效消息解析
- **WHEN** 解码出帧 payload 为 `{"connId":"abc","type":"request","data":"hello"}`
- **THEN** SHALL 解析出 connId 为 `"abc"`、type 为 `"request"`、data 为 `"hello"`

#### Scenario: 无效 JSON 拒绝
- **WHEN** 解码出帧 payload 不是合法 JSON
- **THEN** SHALL 丢弃该消息并记录警告日志

### Requirement: 编解码器作为公共模块
TCP 帧编解码逻辑 MUST 封装在 `packages/tcp-codec/` 下，Gateway 和 Lobby 共同引用。

#### Scenario: 两个服务使用同一编解码器
- **WHEN** Gateway 和 Lobby 进行 TCP 通讯
- **THEN** 双方 SHALL 使用 `packages/tcp-codec/` 提供的相同编解码实现
