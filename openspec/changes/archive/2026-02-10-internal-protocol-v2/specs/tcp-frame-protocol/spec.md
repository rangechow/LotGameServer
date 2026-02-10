## REMOVED Requirements

### Requirement: TCP 帧编解码（4字节长度 + JSON）
**Reason**: 被新的 binary-protocol（38字节 header + protobuf payload）替代
**Migration**: 所有服务迁移到 `packages/protocol/`，移除 `packages/tcp-codec/` 依赖
