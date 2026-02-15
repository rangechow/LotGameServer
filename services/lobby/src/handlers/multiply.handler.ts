import type { TcpClient } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import {
  MsgType,
  encodeProto, decodeProto,
} from '../../../../packages/protocol/src';

export function registerMultiplyHandler(client: TcpClient, logger: Logger): void {
  client.register(MsgType.MULTIPLY_REQ, (header, payload, ctx) => {
    const msg = decodeProto<{ value: number }>('MultiplyRequest', payload);
    logger.info(`Multiply from logicId=${header.logicId}: value=${msg.value}`);

    const result = msg.value * 100;
    const responsePayload = encodeProto('MultiplyResponse', { result });
    ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
  });
}
