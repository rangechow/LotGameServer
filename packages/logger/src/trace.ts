import { AsyncLocalStorage } from 'async_hooks';

export interface TraceContext {
  traceId: string;
  spanId: string;
}

const traceStorage = new AsyncLocalStorage<TraceContext>();

export function runWithTrace<T>(traceId: string, spanId: string, fn: () => T): T {
  return traceStorage.run({ traceId, spanId }, fn);
}

export function getTraceContext(): TraceContext {
  return traceStorage.getStore() ?? { traceId: '-', spanId: '-' };
}
