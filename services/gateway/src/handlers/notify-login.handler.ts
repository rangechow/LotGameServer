import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import { fromBinary, NotifyLoginSuccessSchema } from '../../../../packages/protocol/src';
import { SessionState } from '../models/client-session';
import { logger, clientConnection } from '../systems/service-context';

/**
 * Handler for NOTIFY_LOGIN_SUCCESS internal messages from lobby service.
 * Updates the client session state to LoggedIn and sets the uid.
 */
export function notifyLoginHandler(header: Header, payload: Buffer, _ctx: HandlerContext): void {
  const msg = fromBinary(NotifyLoginSuccessSchema, payload);
  const logicId = msg.logicId;
  const uid = msg.uid;

  const session = clientConnection.getSession(logicId);
  if (!session) {
logger.warn(__LOGSITE__, `NOTIFY_LOGIN_SUCCESS: session not found for logicId=${logicId}`);
    return;
  }

  clientConnection.updateSessionState(logicId, SessionState.LoggedIn, uid);
logger.info(__LOGSITE__, `NOTIFY_LOGIN_SUCCESS: logicId=${logicId}, uid=${uid}, state -> LoggedIn`);
}
