import type { TcpClient } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import type { InternalNodeManager } from '../../../../packages/internal-node/src';
import {
  MsgType, SystemMsgType,
  encodeProto, decodeProto,
} from '../../../../packages/protocol/src';

export function registerMultiplyHandler(
  client: TcpClient,
  logger: Logger,
  internalNodeManager: InternalNodeManager,
): void {
  client.register(MsgType.MULTIPLY_REQ, async (header, payload, ctx) => {
    const msg = decodeProto<{ value: number }>('MultiplyRequest', payload);
    logger.info(`Multiply from logicId=${header.logicId}: value=${msg.value}`);

    try {
      // Request random value from roomsvr via internal TCP
      const reqPayload = encodeProto('GetRandomValueRequest', {});
      const resp = await internalNodeManager
        .getRequester('room')
        .request(SystemMsgType.GET_RANDOM_VALUE_REQ, reqPayload, 0n);

      const randomResp = decodeProto<{ value: number }>('GetRandomValueResponse', resp.payload);
      const result = msg.value * randomResp.value;
      logger.info(`Multiply result: ${msg.value} * ${randomResp.value} = ${result}`);

      const responsePayload = encodeProto('MultiplyResponse', { result });
      ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
    } catch (err) {
      logger.error(`Failed to get random value from roomsvr: ${err instanceof Error ? err.message : err}`);
      // Fallback: multiply by 0 to indicate error
      const responsePayload = encodeProto('MultiplyResponse', { result: 0 });
      ctx.reply(MsgType.MULTIPLY_RESP, responsePayload);
    }
  });
}
