import { Header, createHeader } from './types';
import { encodeFrame } from './frame';
import { SendFrameFn } from './handler';

interface PendingRequest {
  resolve: (result: { header: Header; payload: Buffer }) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class MessageRequester {
  private nextMsgId = 1;
  private pending = new Map<number, PendingRequest>();
  private sendFrame: SendFrameFn;
  private defaultTimeout: number;

  constructor(sendFrame: SendFrameFn, defaultTimeout: number = 5000) {
    this.sendFrame = sendFrame;
    this.defaultTimeout = defaultTimeout;
  }

  request(
    msgType: number,
    payload: Buffer,
    logicId: bigint,
    traceId: bigint = 0n,
    spanId: bigint = 0n,
    timeout?: number,
  ): Promise<{ header: Header; payload: Buffer }> {
    const msgId = this.nextMsgId++;
    if (this.nextMsgId > 0xFFFFFFFF) {
      this.nextMsgId = 1;
    }

    const header = createHeader({
      msgType,
      msgId,
      bodyLen: payload.length,
      logicId,
      traceId,
      spanId,
    });

    this.sendFrame(encodeFrame(header, payload));

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(msgId);
        reject(new Error(`Request timeout for msgId=${msgId}, msgType=0x${msgType.toString(16)}`));
      }, timeout ?? this.defaultTimeout);

      this.pending.set(msgId, { resolve, reject, timer });
    });
  }

  handleResponse(header: Header, payload: Buffer): boolean {
    const pending = this.pending.get(header.msgId);
    if (!pending) return false;

    clearTimeout(pending.timer);
    this.pending.delete(header.msgId);
    pending.resolve({ header, payload });
    return true;
  }

  clear(): void {
    for (const [msgId, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error(`Requester cleared, msgId=${msgId}`));
    }
    this.pending.clear();
  }
}
