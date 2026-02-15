import type { TcpClient } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import {
  MsgType,
  encodeProto, decodeProto,
} from '../../../../packages/protocol/src';

export function registerTextHandler(client: TcpClient, logger: Logger): void {
  client.register(MsgType.TEXT_REQ, (header, payload, ctx) => {
    const msg = decodeProto<{ text: string }>('TextRequest', payload);
    logger.info(`Request from logicId=${header.logicId}: ${msg.text}`);

    const responseText = msg.text === 'hello' ? 'world' : msg.text;
    const responsePayload = encodeProto('TextResponse', { text: responseText });
    ctx.reply(MsgType.TEXT_RESP, responsePayload);
  });
}
