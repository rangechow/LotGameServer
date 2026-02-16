import { describe, it, expect } from 'vitest';
import { Player } from '../models/player';

// ---------------------------------------------------------------------------
// Task 6.3: Player version serialization tests
// ---------------------------------------------------------------------------

describe('Player version serialization', () => {

  // Helper: create a minimal Player instance with known fields
  function createTestPlayer(version?: number): Player {
    return Player.create(
      { logicId: 42n, gatewayNodeId: 7 },
      version,
    );
  }

  it('toBytes / fromBytes without version yields version === undefined', () => {
    const original = createTestPlayer(10);
    expect(original.version).toBe(10);

    const bytes = original.toBytes();
    const restored = Player.fromBytes(bytes);

    // version is a runtime-only field; without an explicit param it must be undefined
    expect(restored.version).toBeUndefined();

    // protobuf data must survive the round-trip
    expect(restored.logicId).toBe(42n);
    expect(restored.gatewayNodeId).toBe(7);
  });

  it('fromBytes with explicit version param preserves the version', () => {
    const original = createTestPlayer(3);
    const bytes = original.toBytes();

    const restored = Player.fromBytes(bytes, 5);

    expect(restored.version).toBe(5);
    expect(restored.logicId).toBe(42n);
    expect(restored.gatewayNodeId).toBe(7);
  });

  it('setOffline preserves the version field', () => {
    const online = createTestPlayer(8);
    expect(online.isOnline()).toBe(true);

    const offline = online.setOffline();

    expect(offline.version).toBe(8);
    expect(offline.gatewayNodeId).toBe(0);
    expect(offline.isOnline()).toBe(false);
    // logicId is unchanged
    expect(offline.logicId).toBe(42n);
  });

  it('version is undefined when created without a version parameter', () => {
    const player = createTestPlayer();
    expect(player.version).toBeUndefined();
  });

  it('version can be mutated via the setter', () => {
    const player = createTestPlayer(1);
    expect(player.version).toBe(1);

    player.version = 99;
    expect(player.version).toBe(99);

    player.version = undefined;
    expect(player.version).toBeUndefined();
  });
});
