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

// --- System message types (0x0000 - 0x00FF) ---
export const MsgType = {
  // System
  CLIENT_CONNECTED: 0x0001,
  CLIENT_DISCONNECTED: 0x0002,
  HEARTBEAT: 0x0010,
  SERVICE_REGISTER_REQ: 0x0020,
  SERVICE_REGISTER_RESP: 0x0021,

  // Framework (0x0100 - 0x0FFF)
  TEXT_REQUEST: 0x0100,
  TEXT_RESPONSE: 0x0101,

  // Binary business messages (0x0200 - 0x02FF)
  CLICK_COORDINATE_REQUEST: 0x0200,
  CLICK_COORDINATE_RESPONSE: 0x0201,
} as const;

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
