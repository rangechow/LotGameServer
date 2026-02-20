import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Lifecycle } from '../lifecycle';
import type { LifecycleLogger } from '../lifecycle';

function createMockLogger(): LifecycleLogger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

describe('Lifecycle', () => {
  let logger: LifecycleLogger;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let exitSpy: any;

  beforeEach(() => {
    logger = createMockLogger();
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
  });

  describe('hook registration and reverse-order execution', () => {
    it('executes hooks in reverse registration order', async () => {
      const lifecycle = new Lifecycle({ logger, timeoutMs: 5000 });
      const order: string[] = [];

      lifecycle.onShutdown('first', () => { order.push('first'); });
      lifecycle.onShutdown('second', () => { order.push('second'); });
      lifecycle.onShutdown('third', () => { order.push('third'); });

      await (lifecycle as any).runHooks(0);

      expect(order).toEqual(['third', 'second', 'first']);
      expect(exitSpy).toHaveBeenCalledWith(0);
    });

    it('executes async hooks in order', async () => {
      const lifecycle = new Lifecycle({ logger, timeoutMs: 5000 });
      const order: string[] = [];

      lifecycle.onShutdown('sync', () => { order.push('sync'); });
      lifecycle.onShutdown('async', async () => {
        await new Promise((r) => setTimeout(r, 10));
        order.push('async');
      });

      await (lifecycle as any).runHooks(0);

      expect(order).toEqual(['async', 'sync']);
    });
  });

  describe('hook failure isolation', () => {
    it('continues executing hooks after a failure', async () => {
      const lifecycle = new Lifecycle({ logger, timeoutMs: 5000 });
      const order: string[] = [];

      lifecycle.onShutdown('first', () => { order.push('first'); });
      lifecycle.onShutdown('failing', () => { throw new Error('hook error'); });
      lifecycle.onShutdown('third', () => { order.push('third'); });

      await (lifecycle as any).runHooks(0);

      expect(order).toEqual(['third', 'first']);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("Shutdown hook 'failing' failed: hook error"),
      );
    });

    it('continues after async hook rejection', async () => {
      const lifecycle = new Lifecycle({ logger, timeoutMs: 5000 });
      const order: string[] = [];

      lifecycle.onShutdown('first', () => { order.push('first'); });
      lifecycle.onShutdown('failing', async () => { throw new Error('async error'); });

      await (lifecycle as any).runHooks(0);

      expect(order).toEqual(['first']);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("Shutdown hook 'failing' failed: async error"),
      );
    });
  });

  describe('shutdown idempotency', () => {
    it('only runs hooks once even if shutdown is called multiple times', async () => {
      const lifecycle = new Lifecycle({ logger, timeoutMs: 5000 });
      let callCount = 0;

      lifecycle.onShutdown('counter', () => { callCount++; });

      (lifecycle as any).shutdown(0);
      (lifecycle as any).shutdown(0);

      await new Promise((r) => setTimeout(r, 50));

      expect(callCount).toBe(1);
    });
  });
});
