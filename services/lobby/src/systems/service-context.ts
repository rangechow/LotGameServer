import type { Logger } from '../../../../packages/logger/src';
import type { InternalNodeManager } from '../../../../packages/internal-node/src';
import type { ClientManager } from './client-manager';
import type { Database } from '../../../../packages/database/src';

export let logger: Logger;
export let internalNodeManager: InternalNodeManager;
export let clientManager: ClientManager;
export let database: Database | undefined;

export function initContext(deps: {
  logger: Logger;
  internalNodeManager: InternalNodeManager;
  clientManager?: ClientManager;
  database?: Database;
}): void {
  logger = deps.logger;
  internalNodeManager = deps.internalNodeManager;
  if (deps.clientManager) {
    clientManager = deps.clientManager;
  }
  database = deps.database;
}

/**
 * Late-bind clientManager after construction (since clientManager
 * depends on gatewayManager which depends on handlers which depend on context).
 */
export function setClientManager(cm: ClientManager): void {
  clientManager = cm;
}
