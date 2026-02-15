import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType, SystemMsgType,
  create, toBinary, fromBinary,
  MultiplyRequestSchema, MultiplyResponseSchema,
  GetRandomValueRequestSchema, GetRandomValueResponseSchema,
} from '../../../../packages/protocol/src';
import { logger, internalNodeManager } from '../systems/service-context';

export async function multiplyHandler(header: Header, payload: Buffer, ctx: HandlerContext): Promise<void> {
  const msg = fromBinary(MultiplyRequestSchema, payload);
  logger.info(`Multiply from logicId=${header.logicId}: value=${msg.value}`);

  try {
    const reqMessage = create(GetRandomValueRequestSchema, {});
    const reqPayload = Buffer.from(toBinary(GetRandomValueRequestSchema, reqMessage));
    const resp = await internalNodeManager
      .getRequester('room')
      .request(SystemMsgType.GET_RANDOM_VALUE_REQ, reqPayload, 0n);

    const randomResp = fromBinary(GetRandomValueResponseSchema, resp.payload);
    const result = msg.value * randomResp.value;
    logger.info(`Multiply result: ${msg.value} * ${randomResp.value} = ${result}`);

    const response = create(MultiplyResponseSchema, { result });
    const responsePayload = Buffer.from(toBinary(MultiplyResponseSchema, response));
    ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
  } catch (err) {
    logger.error(`Failed to get random value from roomsvr: ${err instanceof Error ? err.message : err}`);
    const response = create(MultiplyResponseSchema, { result: 0 });
    const responsePayload = Buffer.from(toBinary(MultiplyResponseSchema, response));
    ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
  }
}
