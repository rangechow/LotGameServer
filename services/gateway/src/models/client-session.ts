/**
 * Session state machine for client connections.
 *
 * Transitions:
 * - New -> Authenticated: auto on connect (dev mode, skip auth)
 * - Authenticated -> LoggedIn: on NOTIFY_LOGIN_SUCCESS from lobby
 * - LoggedIn -> Disconnecting: on NOTIFY_LOGOUT from lobby
 * - Disconnecting -> Disconnected: 10s timeout or client disconnect
 * - Any -> Disconnected: client disconnect
 */
export enum SessionState {
  New = 'new',
  Authenticated = 'authenticated',
  LoggedIn = 'logged_in',
  Disconnecting = 'disconnecting',
  Disconnected = 'disconnected',
}

export interface ClientSession {
  connectionId: string;
  logicId: bigint;
  state: SessionState;
  uid?: bigint;
  disconnectTimer?: ReturnType<typeof setTimeout>;
}
