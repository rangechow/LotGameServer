import type { Logger } from '../../../../packages/logger/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { DownlinkRouter } from './downlink-router';
import type { ClientConnection } from './client-connection';

export let logger: Logger;
export let registry: ServiceRegistry;
export let downlinkRouter: DownlinkRouter;
export let peerNodeIds: Map<string, number>;
export let config: { nodeId: number };
export let clientConnection: ClientConnection;

/**
 * Initialize logger first (before creating systems that depend on it).
 */
export function initLoggerContext(loggerInstance: Logger): void {
  logger = loggerInstance;
}

export function initContext(deps: {
  registry: ServiceRegistry;
  downlinkRouter: DownlinkRouter;
  peerNodeIds: Map<string, number>;
  config: { nodeId: number };
  clientConnection: ClientConnection;
}): void {
  registry = deps.registry;
  downlinkRouter = deps.downlinkRouter;
  peerNodeIds = deps.peerNodeIds;
  config = deps.config;
  clientConnection = deps.clientConnection;
}
