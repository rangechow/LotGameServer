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
import { WsMsgCmd, ServiceId, ProtocolType, buildCmdBase } from '@rangechow/game-protocol';

/** Base for system-level internal messages: SS=SYSTEM(0x00), T=INTERNAL(0x0) */
const SYSTEM_BASE = buildCmdBase(ServiceId.SYSTEM, ProtocolType.INTERNAL);   // 0x00000000
/** Base for room-service internal messages: SS=ROOM(0x02), T=INTERNAL(0x0) */
const ROOM_INTERNAL_BASE = buildCmdBase(ServiceId.ROOM, ProtocolType.INTERNAL); // 0x02000000

export const SystemMsgType = {
  // --- System-level (SS=0x00, T=0) ---
  CLIENT_CONNECTED:      SYSTEM_BASE + 0x0001,  // 0x00000001
  CLIENT_DISCONNECTED:   SYSTEM_BASE + 0x0002,  // 0x00000002
  HEARTBEAT:             SYSTEM_BASE + 0x0010,  // 0x00000010
  SERVICE_REGISTER_REQ:  SYSTEM_BASE + 0x0020,  // 0x00000020
  SERVICE_REGISTER_RESP: SYSTEM_BASE + 0x0021,  // 0x00000021
  // --- Login state notifications (SS=0x00, T=0, 0x0030-0x003F) ---
  NOTIFY_LOGIN_SUCCESS:  SYSTEM_BASE + 0x0030,  // 0x00000030
  NOTIFY_LOGOUT:         SYSTEM_BASE + 0x0031,  // 0x00000031
  // --- Room internal (SS=0x02, T=0) ---
  GET_RANDOM_VALUE_REQ:  ROOM_INTERNAL_BASE + 0x0000,  // 0x02000000
  GET_RANDOM_VALUE_RESP: ROOM_INTERNAL_BASE + 0x0001,  // 0x02000001
} as const;

export type SystemMsgTypeValue = (typeof SystemMsgType)[keyof typeof SystemMsgType];

// --- Merged MsgType (system + client-server from game-shared) ---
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
