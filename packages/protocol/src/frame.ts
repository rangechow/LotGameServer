import { Header, HEADER_SIZE, MAX_BODY_SIZE } from './types';
import { encodeHeader, decodeHeader, HeaderError } from './header';

export function encodeFrame(header: Header, payload: Buffer): Buffer {
  const headerBuf = encodeHeader({ ...header, bodyLen: payload.length });
  return Buffer.concat([headerBuf, payload]);
}

export type FrameCallback = (header: Header, payload: Buffer) => void;
export type FrameErrorCallback = (err: Error) => void;

export class FrameDecoder {
  private buffer: Buffer = Buffer.alloc(0);
  private onFrame: FrameCallback;
  private onError: FrameErrorCallback;

  constructor(onFrame: FrameCallback, onError?: FrameErrorCallback) {
    this.onFrame = onFrame;
    this.onError = onError ?? (() => {});
  }

  feed(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= HEADER_SIZE) {
      let header: Header;
      try {
        header = decodeHeader(this.buffer);
      } catch (err) {
        this.buffer = Buffer.alloc(0);
        this.onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }

      if (header.bodyLen > MAX_BODY_SIZE) {
        this.buffer = Buffer.alloc(0);
        this.onError(new Error(`Frame body size ${header.bodyLen} exceeds max ${MAX_BODY_SIZE}`));
        return;
      }

      const totalLen = HEADER_SIZE + header.bodyLen;
      if (this.buffer.length < totalLen) {
        break; // wait for more data
      }

      const payload = this.buffer.subarray(HEADER_SIZE, totalLen);
      this.buffer = this.buffer.subarray(totalLen);
      this.onFrame(header, payload);
    }
  }
}
