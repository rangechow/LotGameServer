/**
 * WS 帧编解码 — 从 @rangechow/game-protocol 统一消费
 *
 * 之前此文件包含一份基于 Node.js Buffer 的本地实现，
 * 现在替换为从共享库的 re-export，以消除重复代码。
 */
export {
  WS_MAGIC,
  WS_VERSION,
  WS_HEADER_SIZE,
  WsMsgCmd,
  MsgKind,
  encodeWsFrame,
  decodeWsFrame,
} from '@rangechow/game-protocol';
export type { WsFrame, WsMsgCmdValue } from '@rangechow/game-protocol';
