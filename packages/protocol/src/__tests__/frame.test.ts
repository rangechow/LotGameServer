import { describe, it, expect } from 'vitest';
import { encodeFrame, FrameDecoder } from '../frame';
import { createHeader, HEADER_SIZE } from '../types';

describe('encodeFrame', () => {
  it('produces header + payload buffer', () => {
    const header = createHeader({ msgType: 0x0100, bodyLen: 0 });
    const payload = Buffer.from('hello');
    const frame = encodeFrame(header, payload);

    expect(frame.length).toBe(HEADER_SIZE + payload.length);
    // bodyLen in the frame should match payload length (now at offset 12)
    expect(frame.readUInt32BE(12)).toBe(payload.length);
  });

  it('HEADER_SIZE is 44 bytes for v2 protocol', () => {
    expect(HEADER_SIZE).toBe(44);
  });
});

describe('FrameDecoder', () => {
  it('decodes a complete frame in one chunk', () => {
    const header = createHeader({ msgType: 0x0100, bodyLen: 0 });
    const payload = Buffer.from('test-payload');
    const frame = encodeFrame(header, payload);

    const results: Array<{ msgType: number; payload: string }> = [];
    const decoder = new FrameDecoder((h, p) => {
      results.push({ msgType: h.msgType, payload: p.toString() });
    });

    decoder.feed(frame);

    expect(results).toHaveLength(1);
    expect(results[0].msgType).toBe(0x0100);
    expect(results[0].payload).toBe('test-payload');
  });

  it('handles fragmented data (split across multiple feeds)', () => {
    const header = createHeader({ msgType: 0x0101, bodyLen: 0 });
    const payload = Buffer.from('split-data');
    const frame = encodeFrame(header, payload);

    const results: Array<{ msgType: number; payload: string }> = [];
    const decoder = new FrameDecoder((h, p) => {
      results.push({ msgType: h.msgType, payload: p.toString() });
    });

    // Feed byte by byte
    for (let i = 0; i < frame.length; i++) {
      decoder.feed(frame.subarray(i, i + 1));
    }

    expect(results).toHaveLength(1);
    expect(results[0].msgType).toBe(0x0101);
    expect(results[0].payload).toBe('split-data');
  });

  it('decodes multiple frames from a single chunk', () => {
    const payload1 = Buffer.from('msg1');
    const payload2 = Buffer.from('msg2');
    const frame1 = encodeFrame(createHeader({ msgType: 0x01, bodyLen: 0 }), payload1);
    const frame2 = encodeFrame(createHeader({ msgType: 0x02, bodyLen: 0 }), payload2);
    const combined = Buffer.concat([frame1, frame2]);

    const results: Array<{ msgType: number; payload: string }> = [];
    const decoder = new FrameDecoder((h, p) => {
      results.push({ msgType: h.msgType, payload: p.toString() });
    });

    decoder.feed(combined);

    expect(results).toHaveLength(2);
    expect(results[0].msgType).toBe(0x01);
    expect(results[0].payload).toBe('msg1');
    expect(results[1].msgType).toBe(0x02);
    expect(results[1].payload).toBe('msg2');
  });

  it('handles split across header boundary', () => {
    const payload = Buffer.from('boundary');
    const frame = encodeFrame(createHeader({ msgType: 0x0100, bodyLen: 0 }), payload);

    const results: Array<{ payload: string }> = [];
    const decoder = new FrameDecoder((_, p) => {
      results.push({ payload: p.toString() });
    });

    // Split in the middle of the header
    const mid = Math.floor(HEADER_SIZE / 2);
    decoder.feed(frame.subarray(0, mid));
    expect(results).toHaveLength(0);

    decoder.feed(frame.subarray(mid));
    expect(results).toHaveLength(1);
    expect(results[0].payload).toBe('boundary');
  });

  it('calls onError for invalid magic', () => {
    const errors: Error[] = [];
    const decoder = new FrameDecoder(() => {}, (err) => { errors.push(err); });

    const badFrame = Buffer.alloc(HEADER_SIZE);
    badFrame.writeUInt16BE(0x0000, 0); // bad magic

    decoder.feed(badFrame);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain('Invalid magic');
  });

  it('preserves srcId and destId through frame encode/decode', () => {
    const header = createHeader({
      msgType: 0x0020,
      bodyLen: 0,
      srcId: 42,
      destId: 99,
    });
    const payload = Buffer.from('routing-test');
    const frame = encodeFrame(header, payload);

    const results: Array<{ srcId: number; destId: number; payload: string }> = [];
    const decoder = new FrameDecoder((h, p) => {
      results.push({ srcId: h.srcId, destId: h.destId, payload: p.toString() });
    });

    decoder.feed(frame);

    expect(results).toHaveLength(1);
    expect(results[0].srcId).toBe(42);
    expect(results[0].destId).toBe(99);
    expect(results[0].payload).toBe('routing-test');
  });
});
