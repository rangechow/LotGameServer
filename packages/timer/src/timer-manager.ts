export type TimerId = number;
export type TimerCallback = () => void;

interface TimerEntry {
  handle: ReturnType<typeof setTimeout>;
  type: 'delay' | 'interval';
}

export class TimerManager {
  private nextId = 1;
  private timers = new Map<TimerId, TimerEntry>();

  addDelay(delayMs: number, callback: TimerCallback): TimerId {
    const id = this.nextId++;
    const handle = setTimeout(() => {
      this.timers.delete(id);
      callback();
    }, delayMs);
    this.timers.set(id, { handle, type: 'delay' });
    return id;
  }

  addInterval(intervalMs: number, callback: TimerCallback): TimerId {
    const id = this.nextId++;
    const handle = setInterval(callback, intervalMs);
    this.timers.set(id, { handle, type: 'interval' });
    return id;
  }

  cancel(id: TimerId): boolean {
    const entry = this.timers.get(id);
    if (!entry) return false;
    if (entry.type === 'delay') {
      clearTimeout(entry.handle);
    } else {
      clearInterval(entry.handle);
    }
    this.timers.delete(id);
    return true;
  }

  clear(): void {
    for (const [, entry] of this.timers) {
      if (entry.type === 'delay') {
        clearTimeout(entry.handle);
      } else {
        clearInterval(entry.handle);
      }
    }
    this.timers.clear();
  }

  get size(): number {
    return this.timers.size;
  }
}
