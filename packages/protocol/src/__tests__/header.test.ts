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
      srcId: 100,
      destId: 200,
      logicId: 999n,
      traceId: 0xABCDn,
      spanId: 0x1234n,
    });

    const buf = encodeHeader(header);
    expect(buf.length).toBe(HEADER_SIZE);
    expect(buf.length).toBe(44);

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
    expect(decoded.srcId).toBe(0);
    expect(decoded.destId).toBe(0);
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

  it('encodes and decodes srcId / destId correctly', () => {
    const header = createHeader({
      msgType: 0x0020,
      bodyLen: 0,
      srcId: 0xFFFF,
      destId: 0x0001,
    });

    const buf = encodeHeader(header);
    // srcId is at offset 16, uint16 big-endian
    expect(buf.readUInt16BE(16)).toBe(0xFFFF);
    // destId is at offset 18, uint16 big-endian
    expect(buf.readUInt16BE(18)).toBe(0x0001);

    const decoded = decodeHeader(buf);
    expect(decoded.srcId).toBe(0xFFFF);
    expect(decoded.destId).toBe(0x0001);
  });

  it('encodes msgType as uint32 (supports values > 0xFFFF)', () => {
    const header = createHeader({
      msgType: 0x00010200,
      bodyLen: 0,
    });

    const buf = encodeHeader(header);
    // msgType is at offset 4, uint32 big-endian
    expect(buf.readUInt32BE(4)).toBe(0x00010200);

    const decoded = decodeHeader(buf);
    expect(decoded.msgType).toBe(0x00010200);
  });

  it('uses protocol version 2', () => {
    expect(VERSION).toBe(2);

    const header = createHeader({ msgType: 0x0001, bodyLen: 0 });
    expect(header.version).toBe(2);

    const buf = encodeHeader(header);
    expect(buf.readUInt8(2)).toBe(2);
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

  it('rejects old version 1 headers', () => {
    const buf = Buffer.alloc(HEADER_SIZE);
    buf.writeUInt16BE(MAGIC, 0);
    buf.writeUInt8(1, 2); // old version 1
    expect(() => decodeHeader(buf)).toThrow(HeaderError);
    expect(() => decodeHeader(buf)).toThrow('Unsupported protocol version: 1, expected 2');
  });

  it('HEADER_SIZE is 44 bytes', () => {
    expect(HEADER_SIZE).toBe(44);
  });

  it('verifies exact byte layout of encoded header', () => {
    const header = createHeader({
      msgType: 0x00000100,
      bodyLen: 256,
      flags: 0x01,
      msgId: 7,
      srcId: 10,
      destId: 20,
      logicId: 1n,
      traceId: 2n,
      spanId: 3n,
    });

    const buf = encodeHeader(header);

    // Verify each field at its expected offset
    expect(buf.readUInt16BE(0)).toBe(0xEB17);   // magic at offset 0
    expect(buf.readUInt8(2)).toBe(2);            // version at offset 2
    expect(buf.readUInt8(3)).toBe(0x01);         // flags at offset 3
    expect(buf.readUInt32BE(4)).toBe(0x0100);    // msgType at offset 4 (uint32)
    expect(buf.readUInt32BE(8)).toBe(7);         // msgId at offset 8
    expect(buf.readUInt32BE(12)).toBe(256);      // bodyLen at offset 12
    expect(buf.readUInt16BE(16)).toBe(10);       // srcId at offset 16
    expect(buf.readUInt16BE(18)).toBe(20);       // destId at offset 18
    expect(buf.readBigUInt64BE(20)).toBe(1n);    // logicId at offset 20
    expect(buf.readBigUInt64BE(28)).toBe(2n);    // traceId at offset 28
    expect(buf.readBigUInt64BE(36)).toBe(3n);    // spanId at offset 36
  });
});
