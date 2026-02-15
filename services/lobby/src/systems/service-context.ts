import type { Logger } from '../../../../packages/logger/src';
import type { InternalNodeManager } from '../../../../packages/internal-node/src';

export let logger: Logger;
export let internalNodeManager: InternalNodeManager;

export function initContext(deps: {
  logger: Logger;
  internalNodeManager: InternalNodeManager;
}): void {
  logger = deps.logger;
  internalNodeManager = deps.internalNodeManager;
}
