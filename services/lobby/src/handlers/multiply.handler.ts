import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType, SystemMsgType,
  fromBinary,
  MultiplyRequestSchema,
} from '../../../../packages/protocol/src';
import { logger, internalNodeManager } from '../systems/service-context';

export async function multiplyHandler(header: Header, payload: Buffer, ctx: HandlerContext): Promise<void> {
  const msg = fromBinary(MultiplyRequestSchema, payload);
logger.info(__LOGSITE__, `Multiply from logicId=${header.logicId}: value=${msg.value}`);

  try {
    const resp = await internalNodeManager
      .getRequester('room')
      .requestProto(SystemMsgType.GET_RANDOM_VALUE_REQ, {}, 0n);

    const result = msg.value * resp.message.value;
logger.info(__LOGSITE__, `Multiply result: ${msg.value} * ${resp.message.value} = ${result}`);

    ctx.replyProto(MsgType.MULTIPLY_RESP, { result });
  } catch (err) {
logger.error(__LOGSITE__, `Failed to get random value from roomsvr: ${err instanceof Error ? err.message : err}`);
    ctx.replyProto(MsgType.MULTIPLY_RESP, { result: 0 });
  }
}
