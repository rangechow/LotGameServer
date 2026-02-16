import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType, create, toBinary, fromBinary,
  TextRequestSchema, TextResponseSchema,
} from '../../../../packages/protocol/src';
import { logger } from '../systems/service-context';

export function textHandler(header: Header, payload: Buffer, ctx: HandlerContext): void {
  const msg = fromBinary(TextRequestSchema, payload);
logger.info(__LOGSITE__, `Request from logicId=${header.logicId}: ${msg.text}`);

  const responseText = msg.text === 'hello' ? 'world' : msg.text;
  const response = create(TextResponseSchema, { text: responseText });
  const responsePayload = Buffer.from(toBinary(TextResponseSchema, response));
  ctx.reply(MsgType.TEXT_RESP, responsePayload);
}
