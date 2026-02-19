import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import { MsgType } from '../../../../packages/protocol/src';
import { logger, clientManager } from '../systems/service-context';

/**
 * Handler for LOGOUT_REQ from client.
 * Performs logout logic, sends NOTIFY_LOGOUT to gateway, replies LogoutResponse.
 */
export async function logoutHandler(header: Header, _payload: Buffer, ctx: HandlerContext): Promise<void> {
  const logicId = header.logicId;

logger.info(__LOGSITE__, `Logout request: logicId=${logicId}`);

  try {
    await clientManager.performLogout(logicId);

    ctx.replyProto(MsgType.LOGOUT_RESP, { ret: 0 });

logger.info(__LOGSITE__, `Logout success: logicId=${logicId}`);
  } catch (err) {
logger.error(__LOGSITE__, `Logout failed: logicId=${logicId}, error=${err instanceof Error ? err.message : err}`);
    ctx.replyProto(MsgType.LOGOUT_RESP, { ret: -1 });
  }
}
