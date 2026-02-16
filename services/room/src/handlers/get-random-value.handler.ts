import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  SystemMsgType, create, toBinary,
  GetRandomValueResponseSchema,
} from '../../../../packages/protocol/src';
import { logger, randomValueSystem } from '../systems/service-context';

export function getRandomValueHandler(header: Header, _payload: Buffer, ctx: HandlerContext): void {
  const value = randomValueSystem.getValue();
logger.debug(__LOGSITE__, `GET_RANDOM_VALUE_REQ from msgId=${header.msgId}, responding with value=${value}`);
  const response = create(GetRandomValueResponseSchema, { value });
  const responsePayload = Buffer.from(toBinary(GetRandomValueResponseSchema, response));
  ctx.reply(SystemMsgType.GET_RANDOM_VALUE_RESP, responsePayload);
}
