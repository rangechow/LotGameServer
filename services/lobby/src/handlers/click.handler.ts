import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType, create, toBinary, fromBinary,
  ClickCoordinateRequestSchema, ClickCoordinateResponseSchema,
} from '../../../../packages/protocol/src';
import { useRandomValueConf } from '@rangechow/game-config';
import { logger } from '../systems/service-context';

export function clickHandler(header: Header, payload: Buffer, ctx: HandlerContext): void {
  const msg = fromBinary(ClickCoordinateRequestSchema, payload);
  logger.info(__LOGSITE__, `Click from logicId=${header.logicId}: (${msg.x}, ${msg.y})`);

  const conf = useRandomValueConf();
  const all = conf.entries();
  const picked = all[Math.floor(Math.random() * all.length)];
  const ret = picked?.level ?? 0;
  logger.info(__LOGSITE__, `Config lookup: id=${picked?.id}, name=${picked?.name}, level=${ret}`);

  const response = create(ClickCoordinateResponseSchema, { ret });
  const responsePayload = Buffer.from(toBinary(ClickCoordinateResponseSchema, response));
  ctx.reply(MsgType.CLICK_COORDINATE_RESP, responsePayload);
}
