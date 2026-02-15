import { describe, it, expect, vi } from 'vitest';
import { createHandlerContext } from '../handler';
import { createHeader, HEADER_SIZE } from '../types';
import { decodeHeader } from '../header';
import type { Logger } from '../../../logger/src';

function createMockLogger(): Logger {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    close: vi.fn(),
  } as unknown as Logger;
}

describe('createHandlerContext', () => {
  describe('reply', () => {
    it('swaps srcId and destId from original request header', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        msgId: 42,
        srcId: 10,
        destId: 20,
        logicId: 100n,
        traceId: 200n,
        spanId: 300n,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.reply(0x0101, Buffer.from('hello'));

      expect(sentFrames).toHaveLength(1);
      const replyHeader = decodeHeader(sentFrames[0]);

      // srcId/destId MUST be swapped
      expect(replyHeader.srcId).toBe(20);  // original destId
      expect(replyHeader.destId).toBe(10); // original srcId
    });

    it('preserves msgId from original request', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        msgId: 12345,
        srcId: 5,
        destId: 15,
        logicId: 42n,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.reply(0x0101, Buffer.from('world'));

      const replyHeader = decodeHeader(sentFrames[0]);
      expect(replyHeader.msgId).toBe(12345);
    });

    it('preserves logicId, traceId, spanId from original request', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
        logicId: 999n,
        traceId: 0xABCDn,
        spanId: 0x1234n,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.reply(0x0101, Buffer.alloc(0));

      const replyHeader = decodeHeader(sentFrames[0]);
      expect(replyHeader.logicId).toBe(999n);
      expect(replyHeader.traceId).toBe(0xABCDn);
      expect(replyHeader.spanId).toBe(0x1234n);
    });

    it('sets the specified msgType on the reply', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.reply(0x0101, Buffer.alloc(0));

      const replyHeader = decodeHeader(sentFrames[0]);
      expect(replyHeader.msgType).toBe(0x0101);
    });

    it('sets bodyLen correctly from payload', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      const payload = Buffer.from('test-payload');
      ctx.reply(0x0101, payload);

      const replyHeader = decodeHeader(sentFrames[0]);
      expect(replyHeader.bodyLen).toBe(payload.length);

      // Verify the full frame: header + payload
      expect(sentFrames[0].length).toBe(HEADER_SIZE + payload.length);
      expect(sentFrames[0].subarray(HEADER_SIZE).toString()).toBe('test-payload');
    });

    it('handles srcId=0 and destId=0 gracefully (no-op swap)', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 0,
        destId: 0,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.reply(0x0101, Buffer.alloc(0));

      const replyHeader = decodeHeader(sentFrames[0]);
      expect(replyHeader.srcId).toBe(0);
      expect(replyHeader.destId).toBe(0);
    });

    it('handles max uint16 srcId/destId values', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 0xFFFF,
        destId: 0x0001,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.reply(0x0101, Buffer.alloc(0));

      const replyHeader = decodeHeader(sentFrames[0]);
      expect(replyHeader.srcId).toBe(0x0001);  // original destId
      expect(replyHeader.destId).toBe(0xFFFF);  // original srcId
    });
  });

  describe('push', () => {
    it('swaps srcId and destId from original request header', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 30,
        destId: 40,
        logicId: 100n,
        traceId: 200n,
        spanId: 300n,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.push(999n, 0x0102, Buffer.from('push-data'));

      expect(sentFrames).toHaveLength(1);
      const pushHeader = decodeHeader(sentFrames[0]);

      // srcId/destId MUST be swapped
      expect(pushHeader.srcId).toBe(40);  // original destId
      expect(pushHeader.destId).toBe(30); // original srcId
    });

    it('sets msgId to 0 for push messages', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        msgId: 9999,
        srcId: 5,
        destId: 15,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.push(42n, 0x0102, Buffer.alloc(0));

      const pushHeader = decodeHeader(sentFrames[0]);
      expect(pushHeader.msgId).toBe(0);
    });

    it('uses the specified logicId, not the original request logicId', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
        logicId: 100n,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.push(777n, 0x0102, Buffer.alloc(0));

      const pushHeader = decodeHeader(sentFrames[0]);
      expect(pushHeader.logicId).toBe(777n);
    });

    it('preserves traceId and spanId from original request', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
        traceId: 0xDEADBEEFn,
        spanId: 0xCAFEBABEn,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.push(50n, 0x0102, Buffer.alloc(0));

      const pushHeader = decodeHeader(sentFrames[0]);
      expect(pushHeader.traceId).toBe(0xDEADBEEFn);
      expect(pushHeader.spanId).toBe(0xCAFEBABEn);
    });

    it('sets the specified msgType on the push', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.push(1n, 0x0200, Buffer.alloc(0));

      const pushHeader = decodeHeader(sentFrames[0]);
      expect(pushHeader.msgType).toBe(0x0200);
    });

    it('sets bodyLen correctly from payload', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 1,
        destId: 2,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      const payload = Buffer.from('push-payload-data');
      ctx.push(1n, 0x0200, payload);

      const pushHeader = decodeHeader(sentFrames[0]);
      expect(pushHeader.bodyLen).toBe(payload.length);

      // Verify full frame
      expect(sentFrames[0].length).toBe(HEADER_SIZE + payload.length);
      expect(sentFrames[0].subarray(HEADER_SIZE).toString()).toBe('push-payload-data');
    });

    it('handles max uint16 srcId/destId values', () => {
      const logger = createMockLogger();
      const sentFrames: Buffer[] = [];
      const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 0xFFFF,
        destId: 0x0001,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      ctx.push(1n, 0x0200, Buffer.alloc(0));

      const pushHeader = decodeHeader(sentFrames[0]);
      expect(pushHeader.srcId).toBe(0x0001);  // original destId
      expect(pushHeader.destId).toBe(0xFFFF);  // original srcId
    });
  });

  describe('context properties', () => {
    it('exposes the original request header', () => {
      const logger = createMockLogger();
      const sendFrame = vi.fn();

      const requestHeader = createHeader({
        msgType: 0x0100,
        bodyLen: 0,
        srcId: 10,
        destId: 20,
      });

      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      expect(ctx.header).toBe(requestHeader);
    });

    it('exposes the logger', () => {
      const logger = createMockLogger();
      const sendFrame = vi.fn();

      const requestHeader = createHeader({ msgType: 0x0100, bodyLen: 0 });
      const ctx = createHandlerContext(requestHeader, logger, sendFrame);
      expect(ctx.logger).toBe(logger);
    });
  });
});
