import type { TcpClient } from '../../../../packages/network/src';
import type { Logger } from '../../../../packages/logger/src';
import type { InternalNodeManager } from '../../../../packages/internal-node/src';
import { registerTextHandler } from './text.handler';
import { registerClickHandler } from './click.handler';
import { registerMultiplyHandler } from './multiply.handler';

export interface HandlerDeps {
  logger: Logger;
  internalNodeManager: InternalNodeManager;
}

export function registerAllHandlers(client: TcpClient, deps: HandlerDeps): void {
  registerTextHandler(client, deps.logger);
  registerClickHandler(client, deps.logger);
  registerMultiplyHandler(client, deps.logger, deps.internalNodeManager);
}
