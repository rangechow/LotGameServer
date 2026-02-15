// ─────────────────────────────────────────────────────────────────────────────
// FNV-1a 32-bit Hash
// ─────────────────────────────────────────────────────────────────────────────

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * FNV-1a 32-bit hash function.
 *
 * Processes the input string byte-by-byte (UTF-8 encoded) and produces
 * a deterministic unsigned 32-bit integer hash value.
 *
 * @param input - The string to hash
 * @returns An unsigned 32-bit integer hash value
 */
export function fnv1a32(input: string): number {
  let hash = FNV_OFFSET_BASIS;

  for (let i = 0; i < input.length; i++) {
    // Get the char code. For ASCII this is the byte value.
    // For multi-byte characters, we process each byte of the UTF-16 code unit.
    const code = input.charCodeAt(i);

    if (code <= 0x7f) {
      // Single byte (ASCII)
      hash ^= code;
      hash = Math.imul(hash, FNV_PRIME);
    } else if (code <= 0x7ff) {
      // Two bytes
      hash ^= (0xc0 | (code >> 6));
      hash = Math.imul(hash, FNV_PRIME);
      hash ^= (0x80 | (code & 0x3f));
      hash = Math.imul(hash, FNV_PRIME);
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // High surrogate — combine with next char (low surrogate) for 4-byte UTF-8
      const nextCode = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (nextCode >= 0xdc00 && nextCode <= 0xdfff) {
        const codePoint = ((code - 0xd800) << 10) + (nextCode - 0xdc00) + 0x10000;
        hash ^= (0xf0 | (codePoint >> 18));
        hash = Math.imul(hash, FNV_PRIME);
        hash ^= (0x80 | ((codePoint >> 12) & 0x3f));
        hash = Math.imul(hash, FNV_PRIME);
        hash ^= (0x80 | ((codePoint >> 6) & 0x3f));
        hash = Math.imul(hash, FNV_PRIME);
        hash ^= (0x80 | (codePoint & 0x3f));
        hash = Math.imul(hash, FNV_PRIME);
        i++; // Skip the low surrogate
      } else {
        // Lone high surrogate — treat as 3-byte
        hash ^= (0xe0 | (code >> 12));
        hash = Math.imul(hash, FNV_PRIME);
        hash ^= (0x80 | ((code >> 6) & 0x3f));
        hash = Math.imul(hash, FNV_PRIME);
        hash ^= (0x80 | (code & 0x3f));
        hash = Math.imul(hash, FNV_PRIME);
      }
    } else {
      // Three bytes (BMP character)
      hash ^= (0xe0 | (code >> 12));
      hash = Math.imul(hash, FNV_PRIME);
      hash ^= (0x80 | ((code >> 6) & 0x3f));
      hash = Math.imul(hash, FNV_PRIME);
      hash ^= (0x80 | (code & 0x3f));
      hash = Math.imul(hash, FNV_PRIME);
    }
  }

  // >>> 0 ensures the result is an unsigned 32-bit integer
  return hash >>> 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Consistent Hash Ring
// ─────────────────────────────────────────────────────────────────────────────

export interface ConsistentHashRingOptions {
  /** Number of virtual nodes per physical node. Defaults to 150. */
  virtualNodes?: number;
}

interface VirtualNode<T> {
  hash: number;
  key: string;
  value: T;
}

const DEFAULT_VIRTUAL_NODES = 150;

/**
 * A consistent hash ring implementation using virtual nodes for balanced
 * key distribution across a dynamic set of physical nodes.
 *
 * Uses FNV-1a 32-bit hashing and binary search for O(log n) lookups.
 * Adding/removing nodes causes only ~1/n keys to be remapped, where n
 * is the number of physical nodes — a critical property for distributed
 * systems that need to minimize data migration during scaling events.
 *
 * @typeParam T - The type of values stored as node payloads (e.g., server
 *   addresses, service handles, connection objects).
 */
export class ConsistentHashRing<T> {
  private readonly virtualNodeCount: number;

  /**
   * Sorted array of virtual nodes. Maintained in ascending order by hash
   * value to enable binary search during lookups.
   */
  private ring: VirtualNode<T>[] = [];

  /**
   * Map from physical node key to its associated value. Used for tracking
   * physical node count and for removal operations.
   */
  private nodes: Map<string, T> = new Map();

  constructor(options?: ConsistentHashRingOptions) {
    this.virtualNodeCount = options?.virtualNodes ?? DEFAULT_VIRTUAL_NODES;
  }

  /**
   * Add a physical node to the ring.
   *
   * Generates `virtualNodes` virtual nodes with keys formatted as
   * `${key}#${i}` (where i ranges from 0 to virtualNodes-1). Each virtual
   * node is inserted into the sorted ring array at its correct position.
   *
   * If a node with the same key already exists, it will be removed first
   * (idempotent upsert behavior).
   *
   * @param key - Unique identifier for the physical node
   * @param value - The payload associated with this node
   */
  addNode(key: string, value: T): void {
    // Remove existing node with same key to allow re-add (idempotent)
    if (this.nodes.has(key)) {
      this.removeNode(key);
    }

    this.nodes.set(key, value);

    for (let i = 0; i < this.virtualNodeCount; i++) {
      const virtualKey = `${key}#${i}`;
      const hash = fnv1a32(virtualKey);
      const vnode: VirtualNode<T> = { hash, key, value };

      // Binary search for the insertion position to maintain sorted order.
      // This is O(log n) for the search, plus O(n) for the array splice,
      // but addNode is an infrequent operation in production (node join/leave).
      const insertIndex = this.findInsertIndex(hash);
      this.ring.splice(insertIndex, 0, vnode);
    }
  }

  /**
   * Remove a physical node and all its virtual nodes from the ring.
   *
   * If the key does not exist, this is a no-op (safe to call unconditionally).
   *
   * @param key - The physical node key to remove
   */
  removeNode(key: string): void {
    if (!this.nodes.has(key)) {
      return;
    }

    this.nodes.delete(key);

    // Filter out all virtual nodes belonging to this physical node.
    // This is O(n) but removal is an infrequent scaling operation.
    this.ring = this.ring.filter((vnode) => vnode.key !== key);
  }

  /**
   * Find the node responsible for the given hash key.
   *
   * Hashes the key with FNV-1a, then performs a binary search on the ring
   * to find the first virtual node whose hash is >= the target hash. If the
   * target hash exceeds all virtual node hashes, the ring wraps around and
   * returns the first node (consistent with the circular topology).
   *
   * @param hashKey - The key to route (e.g., a player ID, room ID, session key)
   * @returns The value of the responsible physical node, or undefined if the ring is empty
   */
  getNode(hashKey: string): T | undefined {
    if (this.ring.length === 0) {
      return undefined;
    }

    const hash = fnv1a32(hashKey);
    const index = this.findFirstGte(hash);

    // If no node with hash >= target, wrap around to index 0
    if (index >= this.ring.length) {
      return this.ring[0].value;
    }

    return this.ring[index].value;
  }

  /**
   * The number of physical (non-virtual) nodes currently in the ring.
   */
  get size(): number {
    return this.nodes.size;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Binary search: find the index where a new node with the given hash
   * should be inserted to maintain sorted order.
   */
  private findInsertIndex(hash: number): number {
    let lo = 0;
    let hi = this.ring.length;

    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.ring[mid].hash < hash) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    return lo;
  }

  /**
   * Binary search: find the index of the first virtual node whose hash
   * is >= the target hash. Returns ring.length if no such node exists
   * (caller handles wrap-around).
   */
  private findFirstGte(target: number): number {
    let lo = 0;
    let hi = this.ring.length;

    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.ring[mid].hash < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    return lo;
  }
}
