import type { Logger } from '../../../../packages/logger/src';
import type { RandomValueSystem } from './random-value';

export let logger: Logger;
export let randomValueSystem: RandomValueSystem;

export function initContext(deps: {
  logger: Logger;
  randomValueSystem: RandomValueSystem;
}): void {
  logger = deps.logger;
  randomValueSystem = deps.randomValueSystem;
}
