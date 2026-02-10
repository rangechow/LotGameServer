import { MAX_PAYLOAD_SIZE } from './encoder';

const HEADER_SIZE = 4;

export class FrameDecoder {
  private buffer: Buffer = Buffer.alloc(0);
  private onFrame: (payload: string) => void;
  private onError: (err: Error) => void;

  constructor(
    onFrame: (payload: string) => void,
    onError?: (err: Error) => void
  ) {
    this.onFrame = onFrame;
    this.onError = onError ?? (() => {});
  }

  feed(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= HEADER_SIZE) {
      const payloadLength = this.buffer.readUInt32BE(0);

      if (payloadLength > MAX_PAYLOAD_SIZE) {
        this.buffer = Buffer.alloc(0);
        this.onError(
          new Error(`Frame payload size ${payloadLength} exceeds max ${MAX_PAYLOAD_SIZE}`)
        );
        return;
      }

      const totalLength = HEADER_SIZE + payloadLength;
      if (this.buffer.length < totalLength) {
        break; // wait for more data
      }

      const payload = this.buffer.subarray(HEADER_SIZE, totalLength).toString('utf-8');
      this.buffer = this.buffer.subarray(totalLength);
      this.onFrame(payload);
    }
  }
}
