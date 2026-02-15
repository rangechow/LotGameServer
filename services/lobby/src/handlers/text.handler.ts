import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import { MsgType, encodeProto, decodeProto } from '../../../../packages/protocol/src';
import { logger } from '../systems/service-context';

export function textHandler(header: Header, payload: Buffer, ctx: HandlerContext): void {
  const msg = decodeProto<{ text: string }>('TextRequest', payload);
  logger.info(`Request from logicId=${header.logicId}: ${msg.text}`);

  const responseText = msg.text === 'hello' ? 'world' : msg.text;
  const responsePayload = encodeProto('TextResponse', { text: responseText });
  ctx.reply(MsgType.TEXT_RESP, responsePayload);
}
