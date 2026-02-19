import type { HandlerDef } from '../../../../packages/handler-registry/src';
import { MsgType } from '../../../../packages/protocol/src';
import { textHandler } from './text.handler';
import { clickHandler } from './click.handler';
import { multiplyHandler } from './multiply.handler';
import { loginHandler } from './login.handler';
import { heartbeatHandler } from './heartbeat.handler';
import { logoutHandler } from './logout.handler';

export function createAllHandlers(): HandlerDef[] {
  return [
    { cmd: MsgType.TEXT_REQ, handler: textHandler },
    { cmd: MsgType.CLICK_COORDINATE_REQ, handler: clickHandler },
    { cmd: MsgType.MULTIPLY_REQ, handler: multiplyHandler },
    { cmd: MsgType.LOGIN_REQ, handler: loginHandler },
    { cmd: MsgType.HEARTBEAT_REQ, handler: heartbeatHandler },
    { cmd: MsgType.LOGOUT_REQ, handler: logoutHandler },
  ];
}
