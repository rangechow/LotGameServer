import type { TcpClient } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import {
  MsgType,
  encodeProto, decodeProto,
} from '../../../../packages/protocol/src';

export function registerClickHandler(client: TcpClient, logger: Logger): void {
  client.register(MsgType.CLICK_COORDINATE_REQ, (header, payload, ctx) => {
    const msg = decodeProto<{ x: number; y: number }>('ClickCoordinateRequest', payload);
    logger.info(`Click from logicId=${header.logicId}: (${msg.x}, ${msg.y})`);

    const responsePayload = encodeProto('ClickCoordinateResponse', { ret: 0 });
    ctx.reply(MsgType.CLICK_COORDINATE_RESP, responsePayload);
  });
}
