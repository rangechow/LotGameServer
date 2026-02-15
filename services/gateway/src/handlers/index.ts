import type { HandlerDef } from '../../../../packages/handler-registry/src';
import { MsgType } from '../../../../packages/protocol/src';
import { serviceRegisterHandler } from './service-register.handler';

export function createAllHandlers(): HandlerDef[] {
  return [
    { cmd: MsgType.SERVICE_REGISTER_REQ, handler: serviceRegisterHandler },
  ];
}
