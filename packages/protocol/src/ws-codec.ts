/**
 * 共享 WS 帧格式 encode/decode (Node.js 版本)
 *
 * 帧格式:
 * | magic   | 2 bytes | 固定 0x4C17           |
 * | version | 1 byte  | 协议版本 = 1          |
 * | msgType | 2 bytes | 消息类型 ID           |
 * | bodyLen | 4 bytes | body 长度             |
 * | body    | N bytes | protobuf 编码的消息体 |
 */

export const WS_MAGIC = 0x4C17;
export const WS_VERSION = 1;
export const WS_HEADER_SIZE = 9; // 2 + 1 + 2 + 4

// 客户端 <-> 服务端 共享的 WS 消息类型 ID
export const WsMsgType = {
  CLICK_COORDINATE_REQ:  0x0001,
  CLICK_COORDINATE_RESP: 0x0002,
} as const;

/**
 * 编码 WS 帧
 */
export function encodeWsFrame(msgType: number, body: Buffer | Uint8Array): Buffer {
  const totalLen = WS_HEADER_SIZE + body.length;
  const buf = Buffer.alloc(totalLen);

  buf.writeUInt16BE(WS_MAGIC, 0);       // magic  (2 bytes)
  buf.writeUInt8(WS_VERSION, 2);        // version (1 byte)
  buf.writeUInt16BE(msgType, 3);        // msgType (2 bytes)
  buf.writeUInt32BE(body.length, 5);    // bodyLen (4 bytes)
  Buffer.from(body).copy(buf, WS_HEADER_SIZE); // body

  return buf;
}

export interface WsFrame {
  msgType: number;
  body: Buffer;
}

/**
 * 解码 WS 帧
 */
export function decodeWsFrame(data: Buffer | Uint8Array): WsFrame {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);

  if (buf.length < WS_HEADER_SIZE) {
    throw new Error(`WS frame too short: ${buf.length} < ${WS_HEADER_SIZE}`);
  }

  const magic = buf.readUInt16BE(0);
  if (magic !== WS_MAGIC) {
    throw new Error(`Invalid WS magic: 0x${magic.toString(16)}, expected 0x${WS_MAGIC.toString(16)}`);
  }

  const version = buf.readUInt8(2);
  if (version !== WS_VERSION) {
    throw new Error(`Unsupported WS version: ${version}, expected ${WS_VERSION}`);
  }

  const msgType = buf.readUInt16BE(3);
  const bodyLen = buf.readUInt32BE(5);

  if (buf.length < WS_HEADER_SIZE + bodyLen) {
    throw new Error(`WS frame body truncated: have ${buf.length - WS_HEADER_SIZE}, need ${bodyLen}`);
  }

  const body = buf.subarray(WS_HEADER_SIZE, WS_HEADER_SIZE + bodyLen);
  return { msgType, body };
}
