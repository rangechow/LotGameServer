import { describe, it, expect } from 'vitest';
import { encodeHeader, decodeHeader, HeaderError } from '../header';
import { createHeader, MAGIC, VERSION, HEADER_SIZE } from '../types';

describe('header encode/decode', () => {
  it('round-trips a header correctly', () => {
    const header = createHeader({
      msgType: 0x0100,
      bodyLen: 42,
      flags: 0x01,
      msgId: 12345,
      logicId: 999n,
      traceId: 0xABCDn,
      spanId: 0x1234n,
    });

    const buf = encodeHeader(header);
    expect(buf.length).toBe(HEADER_SIZE);

    const decoded = decodeHeader(buf);
    expect(decoded).toEqual(header);
  });

  it('preserves zero values', () => {
    const header = createHeader({ msgType: 0x0001, bodyLen: 0 });
    const decoded = decodeHeader(encodeHeader(header));
    expect(decoded.logicId).toBe(0n);
    expect(decoded.traceId).toBe(0n);
    expect(decoded.spanId).toBe(0n);
    expect(decoded.flags).toBe(0);
    expect(decoded.msgId).toBe(0);
  });

  it('preserves large bigint values', () => {
    const header = createHeader({
      msgType: 0x0100,
      bodyLen: 0,
      logicId: 0xFFFFFFFFFFFFFFFFn,
      traceId: 0x0123456789ABCDEFn,
      spanId: 0xFEDCBA9876543210n,
    });

    const decoded = decodeHeader(encodeHeader(header));
    expect(decoded.logicId).toBe(0xFFFFFFFFFFFFFFFFn);
    expect(decoded.traceId).toBe(0x0123456789ABCDEFn);
    expect(decoded.spanId).toBe(0xFEDCBA9876543210n);
  });

  it('throws HeaderError on buffer too short', () => {
    const buf = Buffer.alloc(10);
    expect(() => decodeHeader(buf)).toThrow(HeaderError);
    expect(() => decodeHeader(buf)).toThrow('Buffer too short');
  });

  it('throws HeaderError on invalid magic', () => {
    const buf = Buffer.alloc(HEADER_SIZE);
    buf.writeUInt16BE(0x0000, 0); // wrong magic
    buf.writeUInt8(VERSION, 2);
    expect(() => decodeHeader(buf)).toThrow(HeaderError);
    expect(() => decodeHeader(buf)).toThrow('Invalid magic');
  });

  it('throws HeaderError on wrong version', () => {
    const buf = Buffer.alloc(HEADER_SIZE);
    buf.writeUInt16BE(MAGIC, 0);
    buf.writeUInt8(99, 2); // wrong version
    expect(() => decodeHeader(buf)).toThrow(HeaderError);
    expect(() => decodeHeader(buf)).toThrow('Unsupported protocol version');
  });
});
