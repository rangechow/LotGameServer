import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import { fromBinary, NotifyLogoutSchema } from '../../../../packages/protocol/src';
import { SessionState } from '../models/client-session';
import { logger, clientConnection } from '../systems/service-context';

/** Disconnect delay after NOTIFY_LOGOUT (ms) */
const DISCONNECT_DELAY_MS = 10_000;

/**
 * Handler for NOTIFY_LOGOUT internal messages from lobby service.
 * Updates the client session state to Disconnecting and starts a
 * 10-second timer to transition to Disconnected.
 */
export function notifyLogoutHandler(header: Header, payload: Buffer, _ctx: HandlerContext): void {
  const msg = fromBinary(NotifyLogoutSchema, payload);
  const logicId = msg.logicId;

  const session = clientConnection.getSession(logicId);
  if (!session) {
logger.warn(__LOGSITE__, `NOTIFY_LOGOUT: session not found for logicId=${logicId}`);
    return;
  }

  clientConnection.updateSessionState(logicId, SessionState.Disconnecting);

  // Start a 10-second timer to clean up the session
  session.disconnectTimer = setTimeout(() => {
    const currentSession = clientConnection.getSession(logicId);
    if (currentSession && currentSession.state === SessionState.Disconnecting) {
logger.info(__LOGSITE__, `NOTIFY_LOGOUT: disconnect timer expired for logicId=${logicId}, cleaning up`);
      // The actual cleanup (removing mappings, sending CLIENT_DISCONNECTED) is handled
      // by handleDisconnection when the WebSocket closes, or we can force it here.
      // For now, just update state.
      clientConnection.updateSessionState(logicId, SessionState.Disconnected);
    }
  }, DISCONNECT_DELAY_MS);

logger.info(__LOGSITE__, `NOTIFY_LOGOUT: logicId=${logicId}, state -> Disconnecting, disconnect timer started (${DISCONNECT_DELAY_MS}ms)`);
}
