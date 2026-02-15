import type { Logger } from '../../../../packages/logger/src';
import type { ServiceRegistry } from '../../../../packages/service-registry/src';
import type { DownlinkRouter } from './downlink-router';

export let logger: Logger;
export let registry: ServiceRegistry;
export let downlinkRouter: DownlinkRouter;
export let peerNodeIds: Map<string, number>;
export let config: { nodeId: number };

export function initContext(deps: {
  logger: Logger;
  registry: ServiceRegistry;
  downlinkRouter: DownlinkRouter;
  peerNodeIds: Map<string, number>;
  config: { nodeId: number };
}): void {
  logger = deps.logger;
  registry = deps.registry;
  downlinkRouter = deps.downlinkRouter;
  peerNodeIds = deps.peerNodeIds;
  config = deps.config;
}
