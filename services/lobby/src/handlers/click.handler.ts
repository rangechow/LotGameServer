import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType, create, toBinary, fromBinary,
  ClickCoordinateRequestSchema, ClickCoordinateResponseSchema,
} from '../../../../packages/protocol/src';
import { logger } from '../systems/service-context';

export function clickHandler(header: Header, payload: Buffer, ctx: HandlerContext): void {
  const msg = fromBinary(ClickCoordinateRequestSchema, payload);
logger.info(__LOGSITE__, `Click from logicId=${header.logicId}: (${msg.x}, ${msg.y})`);

  const response = create(ClickCoordinateResponseSchema, { ret: 0 });
  const responsePayload = Buffer.from(toBinary(ClickCoordinateResponseSchema, response));
  ctx.reply(MsgType.CLICK_COORDINATE_RESP, responsePayload);
}
