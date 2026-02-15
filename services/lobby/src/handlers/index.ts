import type { HandlerDef } from '../../../../packages/handler-registry/src';
import { MsgType } from '../../../../packages/protocol/src';
import { textHandler } from './text.handler';
import { clickHandler } from './click.handler';
import { multiplyHandler } from './multiply.handler';

export function createAllHandlers(): HandlerDef[] {
  return [
    { cmd: MsgType.TEXT_REQ, handler: textHandler },
    { cmd: MsgType.CLICK_COORDINATE_REQ, handler: clickHandler },
    { cmd: MsgType.MULTIPLY_REQ, handler: multiplyHandler },
  ];
}
