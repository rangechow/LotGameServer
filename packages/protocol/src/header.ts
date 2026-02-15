import { Header, HEADER_SIZE, MAGIC, VERSION } from './types';

export function encodeHeader(header: Header): Buffer {
  const buf = Buffer.alloc(HEADER_SIZE);
  buf.writeUInt16BE(header.magic, 0);       // offset 0: magic (2 bytes)
  buf.writeUInt8(header.version, 2);         // offset 2: version (1 byte)
  buf.writeUInt8(header.flags, 3);           // offset 3: flags (1 byte)
  buf.writeUInt32BE(header.msgType, 4);      // offset 4: msgType (4 bytes, was uint16)
  buf.writeUInt32BE(header.msgId, 8);        // offset 8: msgId (4 bytes)
  buf.writeUInt32BE(header.bodyLen, 12);     // offset 12: bodyLen (4 bytes)
  buf.writeUInt16BE(header.srcId, 16);       // offset 16: srcId (2 bytes) -- NEW
  buf.writeUInt16BE(header.destId, 18);      // offset 18: destId (2 bytes) -- NEW
  buf.writeBigUInt64BE(header.logicId, 20);  // offset 20: logicId (8 bytes)
  buf.writeBigUInt64BE(header.traceId, 28);  // offset 28: traceId (8 bytes)
  buf.writeBigUInt64BE(header.spanId, 36);   // offset 36: spanId (8 bytes)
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
    msgType: buf.readUInt32BE(4),
    msgId: buf.readUInt32BE(8),
    bodyLen: buf.readUInt32BE(12),
    srcId: buf.readUInt16BE(16),
    destId: buf.readUInt16BE(18),
    logicId: buf.readBigUInt64BE(20),
    traceId: buf.readBigUInt64BE(28),
    spanId: buf.readBigUInt64BE(36),
  };
}
