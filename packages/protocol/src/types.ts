// --- Protocol constants ---
export const MAGIC = 0xEB17;
export const VERSION = 2;
export const HEADER_SIZE = 44;
export const MAX_BODY_SIZE = 16 * 1024 * 1024; // 16MB

// --- Header interface ---
export interface Header {
  magic: number;
  version: number;
  flags: number;
  msgType: number;
  msgId: number;
  bodyLen: number;
  srcId: number;
  destId: number;
  logicId: bigint;
  traceId: bigint;
  spanId: bigint;
}

// --- System message types (SS=0x00, T=0, server-internal only) ---
export const SystemMsgType = {
  CLIENT_CONNECTED:      0x00000001,
  CLIENT_DISCONNECTED:   0x00000002,
  HEARTBEAT:             0x00000010,
  SERVICE_REGISTER_REQ:  0x00000020,
  SERVICE_REGISTER_RESP: 0x00000021,
} as const;

export type SystemMsgTypeValue = (typeof SystemMsgType)[keyof typeof SystemMsgType];

// --- Merged MsgType (system + client-server from game-shared) ---
import { WsMsgCmd } from '@rangechow/game-protocol';

export const MsgType = { ...SystemMsgType, ...WsMsgCmd } as const;

export type MsgTypeValue = (typeof MsgType)[keyof typeof MsgType];

// --- Flags ---
export const Flags = {
  NONE: 0x00,
  COMPRESSED: 0x01,
} as const;

// --- Helper to create a default header ---
export function createHeader(partial: Partial<Header> & { msgType: number; bodyLen: number }): Header {
  return {
    magic: MAGIC,
    version: VERSION,
    flags: Flags.NONE,
    msgId: 0,
    srcId: 0,
    destId: 0,
    logicId: 0n,
    traceId: 0n,
    spanId: 0n,
    ...partial,
  };
}
