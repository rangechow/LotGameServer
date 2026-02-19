import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import { MsgType } from '../../../../packages/protocol/src';
import { logger, clientManager } from '../systems/service-context';

/**
 * Handler for HEARTBEAT_REQ from client.
 * Updates lastHeartbeatTime on the player and replies with server time.
 */
export function heartbeatHandler(header: Header, _payload: Buffer, ctx: HandlerContext): void {
  const logicId = header.logicId;
  const player = clientManager.getClient(logicId);

  if (!player) {
logger.warn(__LOGSITE__, `Heartbeat from unknown logicId=${logicId}, ignoring`);
    return;
  }

  player.lastHeartbeatTime = Date.now();

  ctx.replyProto(MsgType.HEARTBEAT_RESP, {
    serverTime: BigInt(Date.now()),
  });
}
