import { describe, it, expect } from 'vitest';
import { fnv1a32, ConsistentHashRing } from '../index';

// ─────────────────────────────────────────────────────────────────────────────
// fnv1a32 basic sanity
// ─────────────────────────────────────────────────────────────────────────────

describe('fnv1a32', () => {
  it('returns a uint32 for any input', () => {
    const hash = fnv1a32('hello');
    expect(hash).toBeGreaterThanOrEqual(0);
    expect(hash).toBeLessThanOrEqual(0xffffffff);
    expect(Number.isInteger(hash)).toBe(true);
  });

  it('is deterministic — same input always produces same output', () => {
    expect(fnv1a32('test-key')).toBe(fnv1a32('test-key'));
  });

  it('produces different hashes for different inputs', () => {
    expect(fnv1a32('node-a')).not.toBe(fnv1a32('node-b'));
  });

  it('handles empty string', () => {
    const hash = fnv1a32('');
    expect(hash).toBeGreaterThanOrEqual(0);
    expect(hash).toBeLessThanOrEqual(0xffffffff);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ConsistentHashRing
// ─────────────────────────────────────────────────────────────────────────────

describe('ConsistentHashRing', () => {
  // ── 1. Empty ring ──────────────────────────────────────────────────────

  describe('empty ring lookup', () => {
    it('returns undefined when the ring is empty', () => {
      const ring = new ConsistentHashRing<string>();
      expect(ring.getNode('any-key')).toBeUndefined();
    });

    it('has size 0 when empty', () => {
      const ring = new ConsistentHashRing<string>();
      expect(ring.size).toBe(0);
    });
  });

  // ── 2. Single node ────────────────────────────────────────────────────

  describe('single node', () => {
    it('routes all keys to the single node', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('server-1', 'addr-1');

      // All arbitrary keys must resolve to the only node
      for (let i = 0; i < 100; i++) {
        expect(ring.getNode(`key-${i}`)).toBe('addr-1');
      }
    });
  });

  // ── 3. Add / remove — size tracking ────────────────────────────────────

  describe('add and remove nodes', () => {
    it('size increases as nodes are added', () => {
      const ring = new ConsistentHashRing<string>();
      expect(ring.size).toBe(0);

      ring.addNode('a', 'addr-a');
      expect(ring.size).toBe(1);

      ring.addNode('b', 'addr-b');
      expect(ring.size).toBe(2);

      ring.addNode('c', 'addr-c');
      expect(ring.size).toBe(3);
    });

    it('size decreases as nodes are removed', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('a', 'addr-a');
      ring.addNode('b', 'addr-b');
      ring.addNode('c', 'addr-c');
      expect(ring.size).toBe(3);

      ring.removeNode('b');
      expect(ring.size).toBe(2);

      ring.removeNode('a');
      expect(ring.size).toBe(1);

      ring.removeNode('c');
      expect(ring.size).toBe(0);
    });

    it('re-adding the same key replaces the node (idempotent upsert)', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('a', 'old-addr');
      ring.addNode('a', 'new-addr');
      expect(ring.size).toBe(1);

      // All keys should route to the updated value
      expect(ring.getNode('test')).toBe('new-addr');
    });
  });

  // ── 4. Session affinity / determinism ──────────────────────────────────

  describe('session affinity', () => {
    it('same key always maps to the same node', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('a', 'addr-a');
      ring.addNode('b', 'addr-b');
      ring.addNode('c', 'addr-c');

      const keys = ['player-123', 'room-abc', 'session-xyz', 'user-42'];

      for (const key of keys) {
        const first = ring.getNode(key);
        // Query the same key multiple times
        for (let i = 0; i < 10; i++) {
          expect(ring.getNode(key)).toBe(first);
        }
      }
    });
  });

  // ── 5. Removing a non-existent node ────────────────────────────────────

  describe('remove non-existent node', () => {
    it('does not throw and does not change ring state', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('a', 'addr-a');

      expect(() => ring.removeNode('does-not-exist')).not.toThrow();
      expect(ring.size).toBe(1);
      expect(ring.getNode('any-key')).toBe('addr-a');
    });
  });

  // ── 6. Minimal migration on node addition ──────────────────────────────

  describe('minimal migration on node addition', () => {
    it('migrates approximately 1/4 of keys when a 4th node is added', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('node-1', 'addr-1');
      ring.addNode('node-2', 'addr-2');
      ring.addNode('node-3', 'addr-3');

      const totalKeys = 1000;
      const beforeMap = new Map<string, string>();

      for (let i = 0; i < totalKeys; i++) {
        const key = `test-key-${i}`;
        beforeMap.set(key, ring.getNode(key)!);
      }

      // Add a 4th node
      ring.addNode('node-4', 'addr-4');

      let migratedCount = 0;
      for (let i = 0; i < totalKeys; i++) {
        const key = `test-key-${i}`;
        const after = ring.getNode(key)!;
        if (after !== beforeMap.get(key)) {
          migratedCount++;
        }
      }

      const migrationRatio = migratedCount / totalKeys;

      // Ideal migration ratio is 1/4 = 0.25.
      // Allow +/- 10% tolerance => [0.15, 0.35]
      expect(migrationRatio).toBeGreaterThanOrEqual(0.15);
      expect(migrationRatio).toBeLessThanOrEqual(0.35);
    });
  });

  // ── 7. Migration after node removal ────────────────────────────────────

  describe('migration after node removal', () => {
    it('only keys from the removed node are remapped', () => {
      const ring = new ConsistentHashRing<string>();
      ring.addNode('node-1', 'addr-1');
      ring.addNode('node-2', 'addr-2');
      ring.addNode('node-3', 'addr-3');
      ring.addNode('node-4', 'addr-4');

      const totalKeys = 1000;
      const beforeMap = new Map<string, string>();

      for (let i = 0; i < totalKeys; i++) {
        const key = `test-key-${i}`;
        beforeMap.set(key, ring.getNode(key)!);
      }

      // Remove node-3
      ring.removeNode('node-3');

      let migratedFromRemoved = 0;
      let migratedFromOther = 0;

      for (let i = 0; i < totalKeys; i++) {
        const key = `test-key-${i}`;
        const before = beforeMap.get(key)!;
        const after = ring.getNode(key)!;

        if (before !== after) {
          if (before === 'addr-3') {
            migratedFromRemoved++;
          } else {
            migratedFromOther++;
          }
        }
      }

      // All keys that changed should have previously belonged to the removed node.
      // No key that was on a surviving node should move.
      expect(migratedFromOther).toBe(0);

      // Some keys must have migrated away from the removed node
      expect(migratedFromRemoved).toBeGreaterThan(0);
    });
  });

  // ── Additional edge-case coverage ──────────────────────────────────────

  describe('custom virtualNodes option', () => {
    it('works correctly with a small number of virtual nodes', () => {
      const ring = new ConsistentHashRing<string>({ virtualNodes: 5 });
      ring.addNode('a', 'addr-a');
      ring.addNode('b', 'addr-b');

      expect(ring.size).toBe(2);
      expect(ring.getNode('some-key')).toBeDefined();
    });
  });

  describe('distribution across multiple nodes', () => {
    it('distributes keys across all nodes (no node is starved)', () => {
      const ring = new ConsistentHashRing<string>();
      const nodeCount = 4;
      for (let i = 0; i < nodeCount; i++) {
        ring.addNode(`node-${i}`, `addr-${i}`);
      }

      const distribution = new Map<string, number>();
      const totalKeys = 10000;

      for (let i = 0; i < totalKeys; i++) {
        const node = ring.getNode(`key-${i}`)!;
        distribution.set(node, (distribution.get(node) ?? 0) + 1);
      }

      // Every node should receive at least some keys (no starvation)
      expect(distribution.size).toBe(nodeCount);

      // Each node should handle at least 5% of keys (ideal is 25%)
      for (const [, count] of distribution) {
        expect(count).toBeGreaterThan(totalKeys * 0.05);
      }
    });
  });
});
