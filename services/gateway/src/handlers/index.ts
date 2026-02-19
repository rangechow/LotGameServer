import type { HandlerDef } from '../../../../packages/handler-registry/src';
import { MsgType } from '../../../../packages/protocol/src';
import { serviceRegisterHandler } from './service-register.handler';
import { notifyLoginHandler } from './notify-login.handler';
import { notifyLogoutHandler } from './notify-logout.handler';

export function createAllHandlers(): HandlerDef[] {
  return [
    { cmd: MsgType.SERVICE_REGISTER_REQ, handler: serviceRegisterHandler },
    { cmd: MsgType.NOTIFY_LOGIN_SUCCESS, handler: notifyLoginHandler },
    { cmd: MsgType.NOTIFY_LOGOUT, handler: notifyLogoutHandler },
  ];
}
