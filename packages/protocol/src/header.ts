import { Header, HEADER_SIZE, MAGIC, VERSION } from './types';

export function encodeHeader(header: Header): Buffer {
  const buf = Buffer.alloc(HEADER_SIZE);
  buf.writeUInt16BE(header.magic, 0);
  buf.writeUInt8(header.version, 2);
  buf.writeUInt8(header.flags, 3);
  buf.writeUInt16BE(header.msgType, 4);
  buf.writeUInt32BE(header.msgId, 6);
  buf.writeUInt32BE(header.bodyLen, 10);
  buf.writeBigUInt64BE(header.logicId, 14);
  buf.writeBigUInt64BE(header.traceId, 22);
  buf.writeBigUInt64BE(header.spanId, 30);
  return buf;
}

export class HeaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HeaderError';
  }
}

export function decodeHeader(buf: Buffer): Header {
  if (buf.length < HEADER_SIZE) {
    throw new HeaderError(`Buffer too short: ${buf.length} < ${HEADER_SIZE}`);
  }

  const magic = buf.readUInt16BE(0);
  if (magic !== MAGIC) {
    throw new HeaderError(`Invalid magic: 0x${magic.toString(16)}, expected 0x${MAGIC.toString(16)}`);
  }

  const version = buf.readUInt8(2);
  if (version !== VERSION) {
    throw new HeaderError(`Unsupported protocol version: ${version}, expected ${VERSION}`);
  }

  return {
    magic,
    version,
    flags: buf.readUInt8(3),
    msgType: buf.readUInt16BE(4),
    msgId: buf.readUInt32BE(6),
    bodyLen: buf.readUInt32BE(10),
    logicId: buf.readBigUInt64BE(14),
    traceId: buf.readBigUInt64BE(22),
    spanId: buf.readBigUInt64BE(30),
  };
}
