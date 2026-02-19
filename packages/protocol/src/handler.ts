import { Header, createHeader } from './types';
import { encodeFrame } from './frame';
import type { Logger } from '../../logger/src';
import { create, toBinary } from '@bufbuild/protobuf';
import { getSchemaByCmd } from './cmd-schema-registry';

export interface HandlerContext {
  header: Header;
  logger: Logger;
  /** The TCP peer identifier (ip:port). Present only in TcpServer dispatch. */
  peerId?: string;
  reply: (msgType: number, payload: Buffer) => void;
  push: (logicId: bigint, msgType: number, payload: Buffer) => void;
  /** 通过 cmd 自动查找 Schema 进行 protobuf 编码并回复 */
  replyProto: (msgType: number, message: Record<string, unknown>) => void;
  /** 通过 cmd 自动查找 Schema 进行 protobuf 编码并推送 */
  pushProto: (logicId: bigint, msgType: number, message: Record<string, unknown>) => void;
  /** Send a pre-built header + payload directly. Useful when reply() srcId/destId swap is not desired. */
  sendDirect: (header: Header, payload: Buffer) => void;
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
        srcId: header.destId,
        destId: header.srcId,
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
        srcId: header.destId,
        destId: header.srcId,
        logicId,
        traceId: header.traceId,
        spanId: header.spanId,
      });
      sendFrame(encodeFrame(pushHeader, payload));
    },
    replyProto(msgType: number, message: Record<string, unknown>): void {
      const schema = getSchemaByCmd(msgType);
      const msg = create(schema, message as any);
      const payload = Buffer.from(toBinary(schema, msg));
      this.reply(msgType, payload);
    },
    pushProto(logicId: bigint, msgType: number, message: Record<string, unknown>): void {
      const schema = getSchemaByCmd(msgType);
      const msg = create(schema, message as any);
      const payload = Buffer.from(toBinary(schema, msg));
      this.push(logicId, msgType, payload);
    },
    sendDirect(directHeader: Header, payload: Buffer): void {
      sendFrame(encodeFrame(directHeader, payload));
    },
  };
}
