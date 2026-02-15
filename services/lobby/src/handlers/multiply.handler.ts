import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType, SystemMsgType,
  encodeProto, decodeProto,
} from '../../../../packages/protocol/src';
import { logger, internalNodeManager } from '../systems/service-context';

export async function multiplyHandler(header: Header, payload: Buffer, ctx: HandlerContext): Promise<void> {
  const msg = decodeProto<{ value: number }>('MultiplyRequest', payload);
  logger.info(`Multiply from logicId=${header.logicId}: value=${msg.value}`);

  try {
    const reqPayload = encodeProto('GetRandomValueRequest', {});
    const resp = await internalNodeManager
      .getRequester('room')
      .request(SystemMsgType.GET_RANDOM_VALUE_REQ, reqPayload, 0n);

    const randomResp = decodeProto<{ value: number }>('GetRandomValueResponse', resp.payload);
    const result = msg.value * randomResp.value;
    logger.info(`Multiply result: ${msg.value} * ${randomResp.value} = ${result}`);

    const responsePayload = encodeProto('MultiplyResponse', { result });
    ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
  } catch (err) {
    logger.error(`Failed to get random value from roomsvr: ${err instanceof Error ? err.message : err}`);
    const responsePayload = encodeProto('MultiplyResponse', { result: 0 });
    ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
  }
}
