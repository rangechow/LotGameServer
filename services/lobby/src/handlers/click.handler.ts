import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import { MsgType, encodeProto, decodeProto } from '../../../../packages/protocol/src';
import { logger } from '../systems/service-context';

export function clickHandler(header: Header, payload: Buffer, ctx: HandlerContext): void {
  const msg = decodeProto<{ x: number; y: number }>('ClickCoordinateRequest', payload);
  logger.info(`Click from logicId=${header.logicId}: (${msg.x}, ${msg.y})`);

  const responsePayload = encodeProto('ClickCoordinateResponse', { ret: 0 });
  ctx.reply(MsgType.CLICK_COORDINATE_RESP, responsePayload);
}
