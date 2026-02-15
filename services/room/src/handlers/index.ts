import type { HandlerDef } from '../../../../packages/handler-registry/src';
import { SystemMsgType } from '../../../../packages/protocol/src';
import { getRandomValueHandler } from './get-random-value.handler';

export function createAllHandlers(): HandlerDef[] {
  return [
    { cmd: SystemMsgType.GET_RANDOM_VALUE_REQ, handler: getRandomValueHandler },
  ];
}
