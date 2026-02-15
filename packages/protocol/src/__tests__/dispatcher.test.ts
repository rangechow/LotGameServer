import { describe, it, expect, vi } from 'vitest';
import { MessageDispatcher } from '../dispatcher';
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

describe('MessageDispatcher', () => {
  it('dispatches to registered handler', async () => {
    const logger = createMockLogger();
    const sendFrame = vi.fn();
    const dispatcher = new MessageDispatcher(logger, sendFrame);

    const handler = vi.fn();
    dispatcher.register(0x0100, handler);

    const header = createHeader({ msgType: 0x0100, bodyLen: 5 });
    const payload = Buffer.from('hello');

    await dispatcher.dispatch(header, payload);

    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0][0]).toEqual(header);
    expect(handler.mock.calls[0][1]).toEqual(payload);
  });

  it('warns on unregistered msgType', async () => {
    const logger = createMockLogger();
    const sendFrame = vi.fn();
    const dispatcher = new MessageDispatcher(logger, sendFrame);

    const header = createHeader({ msgType: 0x9999, bodyLen: 0 });
    await dispatcher.dispatch(header, Buffer.alloc(0));

    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('logs error when handler throws', async () => {
    const logger = createMockLogger();
    const sendFrame = vi.fn();
    const dispatcher = new MessageDispatcher(logger, sendFrame);

    dispatcher.register(0x0100, async () => {
      throw new Error('boom');
    });

    const header = createHeader({ msgType: 0x0100, bodyLen: 0 });
    await dispatcher.dispatch(header, Buffer.alloc(0));

    expect(logger.error).toHaveBeenCalledOnce();
  });

  it('provides reply function via handler context', async () => {
    const logger = createMockLogger();
    const sentFrames: Buffer[] = [];
    const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };
    const dispatcher = new MessageDispatcher(logger, sendFrame);

    dispatcher.register(0x0100, async (_header, _payload, ctx) => {
      ctx.reply(0x0101, Buffer.from('world'));
    });

    const header = createHeader({ msgType: 0x0100, bodyLen: 0, logicId: 42n });
    await dispatcher.dispatch(header, Buffer.alloc(0));

    expect(sentFrames).toHaveLength(1);
    // The reply frame should exist and have non-zero length
    expect(sentFrames[0].length).toBeGreaterThan(0);
  });

  it('reply via dispatch swaps srcId/destId from original request', async () => {
    const logger = createMockLogger();
    const sentFrames: Buffer[] = [];
    const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };
    const dispatcher = new MessageDispatcher(logger, sendFrame);

    dispatcher.register(0x0100, async (_header, _payload, ctx) => {
      ctx.reply(0x0101, Buffer.from('data'));
    });

    const header = createHeader({
      msgType: 0x0100,
      bodyLen: 0,
      srcId: 100,
      destId: 200,
      logicId: 42n,
    });
    await dispatcher.dispatch(header, Buffer.alloc(0));

    expect(sentFrames).toHaveLength(1);
    const replyHeader = decodeHeader(sentFrames[0]);
    expect(replyHeader.srcId).toBe(200);  // original destId
    expect(replyHeader.destId).toBe(100); // original srcId
  });

  it('push via dispatch swaps srcId/destId from original request', async () => {
    const logger = createMockLogger();
    const sentFrames: Buffer[] = [];
    const sendFrame = (frame: Buffer) => { sentFrames.push(frame); };
    const dispatcher = new MessageDispatcher(logger, sendFrame);

    dispatcher.register(0x0100, async (_header, _payload, ctx) => {
      ctx.push(999n, 0x0102, Buffer.from('push'));
    });

    const header = createHeader({
      msgType: 0x0100,
      bodyLen: 0,
      srcId: 50,
      destId: 60,
    });
    await dispatcher.dispatch(header, Buffer.alloc(0));

    expect(sentFrames).toHaveLength(1);
    const pushHeader = decodeHeader(sentFrames[0]);
    expect(pushHeader.srcId).toBe(60);  // original destId
    expect(pushHeader.destId).toBe(50); // original srcId
    expect(pushHeader.logicId).toBe(999n);
    expect(pushHeader.msgId).toBe(0);
  });
});
