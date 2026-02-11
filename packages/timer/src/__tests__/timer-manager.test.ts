import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TimerManager } from '../timer-manager';

describe('TimerManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('addDelay', () => {
    it('fires callback after delay', () => {
      const tm = new TimerManager();
      const cb = vi.fn();

      tm.addDelay(1000, cb);
      expect(cb).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);
      expect(cb).toHaveBeenCalledOnce();
    });

    it('fires only once', () => {
      const tm = new TimerManager();
      const cb = vi.fn();

      tm.addDelay(500, cb);
      vi.advanceTimersByTime(2000);
      expect(cb).toHaveBeenCalledOnce();
    });

    it('removes itself from map after firing', () => {
      const tm = new TimerManager();
      tm.addDelay(100, () => {});
      expect(tm.size).toBe(1);

      vi.advanceTimersByTime(100);
      expect(tm.size).toBe(0);
    });

    it('returns unique ids', () => {
      const tm = new TimerManager();
      const id1 = tm.addDelay(100, () => {});
      const id2 = tm.addDelay(200, () => {});
      expect(id1).not.toBe(id2);
    });
  });

  describe('addInterval', () => {
    it('fires callback repeatedly', () => {
      const tm = new TimerManager();
      const cb = vi.fn();

      tm.addInterval(100, cb);

      vi.advanceTimersByTime(350);
      expect(cb).toHaveBeenCalledTimes(3);
    });

    it('stays in the map', () => {
      const tm = new TimerManager();
      tm.addInterval(100, () => {});

      vi.advanceTimersByTime(500);
      expect(tm.size).toBe(1);
    });
  });

  describe('cancel', () => {
    it('cancels a pending delay', () => {
      const tm = new TimerManager();
      const cb = vi.fn();
      const id = tm.addDelay(1000, cb);

      expect(tm.cancel(id)).toBe(true);
      vi.advanceTimersByTime(2000);
      expect(cb).not.toHaveBeenCalled();
      expect(tm.size).toBe(0);
    });

    it('cancels an interval', () => {
      const tm = new TimerManager();
      const cb = vi.fn();
      const id = tm.addInterval(100, cb);

      vi.advanceTimersByTime(250);
      expect(cb).toHaveBeenCalledTimes(2);

      expect(tm.cancel(id)).toBe(true);
      vi.advanceTimersByTime(500);
      expect(cb).toHaveBeenCalledTimes(2); // no more calls
    });

    it('returns false for unknown id', () => {
      const tm = new TimerManager();
      expect(tm.cancel(999)).toBe(false);
    });
  });

  describe('clear', () => {
    it('removes all timers', () => {
      const tm = new TimerManager();
      const cb1 = vi.fn();
      const cb2 = vi.fn();

      tm.addDelay(100, cb1);
      tm.addInterval(200, cb2);
      expect(tm.size).toBe(2);

      tm.clear();
      expect(tm.size).toBe(0);

      vi.advanceTimersByTime(1000);
      expect(cb1).not.toHaveBeenCalled();
      expect(cb2).not.toHaveBeenCalled();
    });
  });

  describe('size', () => {
    it('tracks active timers correctly', () => {
      const tm = new TimerManager();
      expect(tm.size).toBe(0);

      const id1 = tm.addDelay(100, () => {});
      const id2 = tm.addInterval(200, () => {});
      expect(tm.size).toBe(2);

      tm.cancel(id1);
      expect(tm.size).toBe(1);

      tm.cancel(id2);
      expect(tm.size).toBe(0);
    });
  });
});
