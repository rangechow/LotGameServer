import { Header, createHeader } from './types';
import { encodeFrame } from './frame';
import type { Logger } from '../../logger/src';

export interface HandlerContext {
  header: Header;
  logger: Logger;
  reply: (msgType: number, payload: Buffer) => void;
  push: (logicId: bigint, msgType: number, payload: Buffer) => void;
}

export interface MessageHandler {
  msgType: number;
  handle: (header: Header, payload: Buffer, ctx: HandlerContext) => Promise<void> | void;
}

export type SendFrameFn = (frame: Buffer) => void;

export function createHandlerContext(
  header: Header,
  logger: Logger,
  sendFrame: SendFrameFn,
): HandlerContext {
  return {
    header,
    logger,
    reply(msgType: number, payload: Buffer): void {
      const replyHeader = createHeader({
        msgType,
        msgId: header.msgId,
        bodyLen: payload.length,
        logicId: header.logicId,
        traceId: header.traceId,
        spanId: header.spanId,
      });
      sendFrame(encodeFrame(replyHeader, payload));
    },
    push(logicId: bigint, msgType: number, payload: Buffer): void {
      const pushHeader = createHeader({
        msgType,
        msgId: 0,
        bodyLen: payload.length,
        logicId,
        traceId: header.traceId,
        spanId: header.spanId,
      });
      sendFrame(encodeFrame(pushHeader, payload));
    },
  };
}
