import type { TcpServer } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import { SystemMsgType, encodeProto } from '../../../../packages/protocol/src';
import type { RandomValueSystem } from '../systems/random-value';

export function registerGetRandomValueHandler(
  server: TcpServer,
  randomValueSystem: RandomValueSystem,
  logger: Logger,
): void {
  server.register(SystemMsgType.GET_RANDOM_VALUE_REQ, (header, _payload, ctx) => {
    const value = randomValueSystem.getValue();
    logger.debug(`GET_RANDOM_VALUE_REQ from msgId=${header.msgId}, responding with value=${value}`);
    const responsePayload = encodeProto('GetRandomValueResponse', { value });
    ctx.reply(SystemMsgType.GET_RANDOM_VALUE_RESP, responsePayload);
  });
}
