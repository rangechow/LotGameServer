import { describe, it, expect, beforeEach } from 'vitest';
import { ServiceRegistry } from '../index';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convenience factory so each test starts with a fresh registry.
 */
function createRegistry(): ServiceRegistry {
  return new ServiceRegistry();
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────────────────

describe('ServiceRegistry', () => {
  let registry: ServiceRegistry;

  beforeEach(() => {
    registry = createRegistry();
  });

  // ── 1. Register single instance ──────────────────────────────────────

  describe('register single instance', () => {
    it('returns code 0 and message "OK" on success', () => {
      const result = registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });

      expect(result.code).toBe(0);
      expect(result.message).toBe('OK');
    });

    it('populates isRegistered for the peerId', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      expect(registry.isRegistered('10.0.0.1:9100')).toBe(true);
    });

    it('maps cmds to the correct serviceType in the route table', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });

      expect(registry.getServiceType(0x0100)).toBe('lobby');
      expect(registry.getServiceType(0x0101)).toBe('lobby');
    });

    it('creates a service pool with one node', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      const pool = registry.getServicePool('lobby');
      expect(pool).toBeDefined();
      expect(pool!.size).toBe(1);
    });

    it('pool routes all keys to the single registered peerId', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      const pool = registry.getServicePool('lobby')!;
      expect(pool.getNode('player-123')).toBe('10.0.0.1:9100');
      expect(pool.getNode('player-456')).toBe('10.0.0.1:9100');
    });

    it('adds peerId to getAllPeerIds', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      expect(registry.getAllPeerIds()).toEqual(['10.0.0.1:9100']);
    });
  });

  // ── 2. Register two instances of same serviceType ────────────────────

  describe('register two instances of same serviceType', () => {
    it('both succeed with code 0', () => {
      const r1 = registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });
      const r2 = registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100, 0x0101],
      });

      expect(r1.code).toBe(0);
      expect(r2.code).toBe(0);
    });

    it('pool has two nodes', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      const pool = registry.getServicePool('lobby')!;
      expect(pool.size).toBe(2);
    });

    it('both peerIds appear in getAllPeerIds', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      const peers = registry.getAllPeerIds();
      expect(peers).toContain('10.0.0.1:9100');
      expect(peers).toContain('10.0.0.2:9100');
      expect(peers).toHaveLength(2);
    });

    it('same cmds map to same serviceType (no conflict)', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100, 0x0101],
      });

      expect(registry.getServiceType(0x0100)).toBe('lobby');
      expect(registry.getServiceType(0x0101)).toBe('lobby');
    });
  });

  // ── 3. Register with duplicate serviceId ─────────────────────────────

  describe('duplicate serviceId', () => {
    it('returns code 1 when serviceId is already registered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      const result = registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1', // same serviceId
        cmds: [0x0100],
      });

      expect(result.code).toBe(1);
      expect(result.message).toBe('Service ID already registered: lobby-1');
    });

    it('does not modify the registry when serviceId conflicts', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      // Only the first peerId should be registered
      expect(registry.isRegistered('10.0.0.1:9100')).toBe(true);
      expect(registry.isRegistered('10.0.0.2:9100')).toBe(false);
      expect(registry.getAllPeerIds()).toHaveLength(1);
    });
  });

  // ── 4. Register with cmd already mapped to different serviceType ─────

  describe('cmd conflict across service types', () => {
    it('returns code 2 when a cmd is already mapped to another serviceType', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });

      const result = registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200, 0x0100], // 0x0100 already belongs to "lobby"
      });

      expect(result.code).toBe(2);
      expect(result.message).toBe('Cmd 256 already mapped to service type: lobby');
    });

    it('does not modify the registry when cmd conflicts (all-or-nothing)', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200, 0x0100], // conflict on 0x0100
      });

      // battle-1 should NOT be registered
      expect(registry.isRegistered('10.0.0.2:9200')).toBe(false);

      // 0x0200 should NOT have been added to the route table
      expect(registry.getServiceType(0x0200)).toBeUndefined();

      // No pool should exist for "battle"
      expect(registry.getServicePool('battle')).toBeUndefined();
    });
  });

  // ── 5. Unregister instance ───────────────────────────────────────────

  describe('unregister instance', () => {
    it('removes the peerId from isRegistered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      expect(registry.isRegistered('10.0.0.1:9100')).toBe(false);
    });

    it('removes the peerId from getAllPeerIds', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      expect(registry.getAllPeerIds()).toHaveLength(0);
    });

    it('removes the peerId from the service pool', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      const pool = registry.getServicePool('lobby')!;
      expect(pool.size).toBe(1);
      // All keys should now route to the remaining instance
      expect(pool.getNode('any-key')).toBe('10.0.0.2:9100');
    });

    it('is a no-op for an unregistered peerId', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      // Should not throw
      expect(() => registry.unregister('10.0.0.99:9999')).not.toThrow();

      // Original instance should be unaffected
      expect(registry.isRegistered('10.0.0.1:9100')).toBe(true);
    });
  });

  // ── 6. Unregister last instance of a serviceType ─────────────────────

  describe('unregister last instance of a serviceType', () => {
    it('removes cmd routes when the last instance of a serviceType is unregistered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });

      registry.unregister('10.0.0.1:9100');

      expect(registry.getServiceType(0x0100)).toBeUndefined();
      expect(registry.getServiceType(0x0101)).toBeUndefined();
    });

    it('removes the service pool when the last instance is unregistered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      expect(registry.getServicePool('lobby')).toBeUndefined();
    });

    it('preserves cmd routes when other instances of the same type remain', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100, 0x0101],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100, 0x0101],
      });

      registry.unregister('10.0.0.1:9100');

      // Routes should still exist because lobby-2 is still registered
      expect(registry.getServiceType(0x0100)).toBe('lobby');
      expect(registry.getServiceType(0x0101)).toBe('lobby');

      // Pool should still exist with one node
      const pool = registry.getServicePool('lobby')!;
      expect(pool.size).toBe(1);
    });
  });

  // ── 7. getServiceType ────────────────────────────────────────────────

  describe('getServiceType', () => {
    it('returns the correct serviceType for a registered cmd', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });

      expect(registry.getServiceType(0x0100)).toBe('lobby');
      expect(registry.getServiceType(0x0200)).toBe('battle');
    });

    it('returns undefined for an unregistered cmd', () => {
      expect(registry.getServiceType(0xFFFF)).toBeUndefined();
    });
  });

  // ── 8. getServicePool and consistent hash routing ────────────────────

  describe('getServicePool', () => {
    it('returns the hash ring for a registered serviceType', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      const pool = registry.getServicePool('lobby');
      expect(pool).toBeDefined();
      expect(pool!.size).toBe(1);
    });

    it('returns undefined for an unregistered serviceType', () => {
      expect(registry.getServicePool('nonexistent')).toBeUndefined();
    });

    it('getNode on the pool returns a valid peerId for routing', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      const pool = registry.getServicePool('lobby')!;
      const validPeers = new Set(['10.0.0.1:9100', '10.0.0.2:9100']);

      // Verify that getNode returns one of the registered peerIds
      for (let i = 0; i < 50; i++) {
        const routed = pool.getNode(`player-${i}`);
        expect(validPeers.has(routed!)).toBe(true);
      }
    });

    it('consistent hash provides session affinity', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      const pool = registry.getServicePool('lobby')!;

      // Same key should always route to the same node
      const firstResult = pool.getNode('player-123');
      for (let i = 0; i < 20; i++) {
        expect(pool.getNode('player-123')).toBe(firstResult);
      }
    });
  });

  // ── 9. isRegistered ──────────────────────────────────────────────────

  describe('isRegistered', () => {
    it('returns true for a registered peerId', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      expect(registry.isRegistered('10.0.0.1:9100')).toBe(true);
    });

    it('returns false for an unregistered peerId', () => {
      expect(registry.isRegistered('10.0.0.1:9100')).toBe(false);
    });

    it('returns false after unregistering', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      expect(registry.isRegistered('10.0.0.1:9100')).toBe(false);
    });
  });

  // ── 10. getAllPeerIds ─────────────────────────────────────────────────

  describe('getAllPeerIds', () => {
    it('returns empty array when no instances are registered', () => {
      expect(registry.getAllPeerIds()).toEqual([]);
    });

    it('returns all registered peerIds', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });
      registry.register('10.0.0.3:9300', {
        serviceType: 'chat',
        serviceId: 'chat-1',
        cmds: [0x0300],
      });

      const peers = registry.getAllPeerIds();
      expect(peers).toHaveLength(3);
      expect(peers).toContain('10.0.0.1:9100');
      expect(peers).toContain('10.0.0.2:9200');
      expect(peers).toContain('10.0.0.3:9300');
    });

    it('reflects unregistrations', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });

      registry.unregister('10.0.0.1:9100');

      const peers = registry.getAllPeerIds();
      expect(peers).toHaveLength(1);
      expect(peers).toContain('10.0.0.2:9200');
    });
  });

  // ── 11. Multi-serviceType isolation ──────────────────────────────────

  describe('multi-serviceType isolation', () => {
    it('maintains separate pools for different service types', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });

      const lobbyPool = registry.getServicePool('lobby')!;
      const battlePool = registry.getServicePool('battle')!;

      expect(lobbyPool.size).toBe(1);
      expect(battlePool.size).toBe(1);

      expect(lobbyPool.getNode('any-key')).toBe('10.0.0.1:9100');
      expect(battlePool.getNode('any-key')).toBe('10.0.0.2:9200');
    });

    it('unregistering one serviceType does not affect another', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });

      registry.unregister('10.0.0.1:9100');

      // Lobby should be gone
      expect(registry.getServicePool('lobby')).toBeUndefined();
      expect(registry.getServiceType(0x0100)).toBeUndefined();

      // Battle should be untouched
      expect(registry.getServicePool('battle')).toBeDefined();
      expect(registry.getServiceType(0x0200)).toBe('battle');
    });
  });

  // ── 12. Register with empty cmds ─────────────────────────────────────

  describe('register with empty cmds', () => {
    it('succeeds with code 0', () => {
      const result = registry.register('10.0.0.1:9100', {
        serviceType: 'monitor',
        serviceId: 'monitor-1',
        cmds: [],
      });

      expect(result.code).toBe(0);
      expect(result.message).toBe('OK');
    });

    it('instance is registered and has a pool', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'monitor',
        serviceId: 'monitor-1',
        cmds: [],
      });

      expect(registry.isRegistered('10.0.0.1:9100')).toBe(true);
      expect(registry.getServicePool('monitor')).toBeDefined();
    });

    it('unregister cleans up without errors', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'monitor',
        serviceId: 'monitor-1',
        cmds: [],
      });

      expect(() => registry.unregister('10.0.0.1:9100')).not.toThrow();
      expect(registry.isRegistered('10.0.0.1:9100')).toBe(false);
      expect(registry.getServicePool('monitor')).toBeUndefined();
    });
  });

  // ── 13. Re-registration after unregister ─────────────────────────────

  describe('re-registration after unregister', () => {
    it('allows re-registering a serviceId after it was unregistered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      // Should be able to register same serviceId with a new peerId
      const result = registry.register('10.0.0.5:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      expect(result.code).toBe(0);
      expect(registry.isRegistered('10.0.0.5:9100')).toBe(true);
      expect(registry.getServiceType(0x0100)).toBe('lobby');
    });
  });

  // ── 14. getAllServiceTypes ───────────────────────────────────────────

  describe('getAllServiceTypes', () => {
    it('returns empty array when no instances are registered', () => {
      expect(registry.getAllServiceTypes()).toEqual([]);
    });

    it('returns a single service type when one type is registered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });

      expect(registry.getAllServiceTypes()).toEqual(['lobby']);
    });

    it('returns all distinct service types when multiple types are registered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });
      registry.register('10.0.0.3:9300', {
        serviceType: 'chat',
        serviceId: 'chat-1',
        cmds: [0x0300],
      });

      const types = registry.getAllServiceTypes();
      expect(types).toHaveLength(3);
      expect(types).toContain('lobby');
      expect(types).toContain('battle');
      expect(types).toContain('chat');
    });

    it('does not duplicate service type when multiple instances of the same type exist', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      expect(registry.getAllServiceTypes()).toEqual(['lobby']);
    });

    it('removes the service type after the last instance is unregistered', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9200', {
        serviceType: 'battle',
        serviceId: 'battle-1',
        cmds: [0x0200],
      });

      registry.unregister('10.0.0.1:9100');

      const types = registry.getAllServiceTypes();
      expect(types).toHaveLength(1);
      expect(types).toContain('battle');
      expect(types).not.toContain('lobby');
    });

    it('keeps the service type when some instances of that type still remain', () => {
      registry.register('10.0.0.1:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-1',
        cmds: [0x0100],
      });
      registry.register('10.0.0.2:9100', {
        serviceType: 'lobby',
        serviceId: 'lobby-2',
        cmds: [0x0100],
      });

      registry.unregister('10.0.0.1:9100');

      expect(registry.getAllServiceTypes()).toEqual(['lobby']);
    });
  });
});
