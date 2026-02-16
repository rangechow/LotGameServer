import { ConsistentHashRing } from '../../consistent-hash/src';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Represents a single backend service instance that has registered with the
 * Gateway. Each instance declares which commands (MsgType values) it can
 * handle, enabling the Gateway to route incoming client messages to the
 * correct service process.
 */
export interface ServiceInstance {
  /** TCP connection identifier (address:port) — used as the hash ring key. */
  peerId: string;
  /** Logical service category, e.g. "lobby", "chat", "battle". */
  serviceType: string;
  /** Unique instance identifier, e.g. "lobby-1", "lobby-2". */
  serviceId: string;
  /** MsgType values this instance declares it can handle. */
  cmds: number[];
}

/**
 * The shape expected from a registration request. Mirrors the Protobuf
 * `ServiceRegisterRequest` message but expressed as a plain TypeScript
 * interface so the registry has no hard dependency on protobuf runtime.
 */
export interface ServiceRegisterRequest {
  serviceType: string;
  serviceId: string;
  cmds: number[];
}

/**
 * The shape returned by the `register` method. Mirrors the Protobuf
 * `ServiceRegisterResponse` message.
 *
 * Error codes:
 *  - 0: Success
 *  - 1: Duplicate serviceId
 *  - 2: Command already mapped to a different serviceType
 */
export interface ServiceRegisterResponse {
  code: number;
  message: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// ServiceRegistry
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Central registry that the Gateway process uses to:
 *
 *  1. Track which backend service instances are currently connected.
 *  2. Map each command (MsgType) to the service type that handles it.
 *  3. Load-balance requests across instances of the same service type
 *     using consistent hashing (so that the same player/session key
 *     always routes to the same instance, unless the topology changes).
 *
 * **Thread-safety note:** This class is designed for single-threaded use
 * within one Gateway process (Node.js event loop). All mutations are
 * synchronous and atomic within a single tick — no external locking is
 * required.
 *
 * **Data structures:**
 *
 * ```
 * instances:       serviceId  → ServiceInstance
 * peerToServiceId: peerId     → serviceId    (reverse lookup for unregister)
 * cmdRouteTable:   cmd        → serviceType  (which service type handles it)
 * servicePools:    serviceType → ConsistentHashRing<string>  (ring of peerIds)
 * ```
 */
export class ServiceRegistry {
  // ── Internal maps ────────────────────────────────────────────────────

  /** serviceId -> ServiceInstance */
  private instances: Map<string, ServiceInstance> = new Map();

  /** peerId -> serviceId (reverse lookup for O(1) unregister-by-peer) */
  private peerToServiceId: Map<string, string> = new Map();

  /** cmd (MsgType value) -> serviceType */
  private cmdRouteTable: Map<number, string> = new Map();

  /** serviceType -> ConsistentHashRing of peerIds */
  private servicePools: Map<string, ConsistentHashRing<string>> = new Map();

  // ── Registration ─────────────────────────────────────────────────────

  /**
   * Register a backend service instance.
   *
   * Validation rules (checked in order):
   *  1. `serviceId` must not already be registered.
   *  2. Each cmd in `request.cmds` must either be unmapped, or already
   *     mapped to the **same** serviceType. Mapping a cmd to a different
   *     serviceType is a conflict.
   *
   * On success the instance is stored, the cmd route table is updated,
   * and the instance's peerId is added to the consistent hash ring for
   * its serviceType.
   *
   * @param peerId  - The TCP connection identifier (e.g. "10.0.0.5:9100")
   * @param request - The decoded ServiceRegisterRequest payload
   * @returns A response with code 0 on success, or a non-zero error code
   */
  register(peerId: string, request: ServiceRegisterRequest): ServiceRegisterResponse {
    const { serviceType, serviceId, cmds } = request;

    // ── 1. Duplicate serviceId check ──────────────────────────────────
    if (this.instances.has(serviceId)) {
      return { code: 1, message: `Service ID already registered: ${serviceId}` };
    }

    // ── 2. Cmd conflict check ─────────────────────────────────────────
    // Validate ALL cmds before mutating any state to keep the registry
    // in a consistent state on failure (all-or-nothing semantics).
    for (const cmd of cmds) {
      const existingType = this.cmdRouteTable.get(cmd);
      if (existingType !== undefined && existingType !== serviceType) {
        return {
          code: 2,
          message: `Cmd ${cmd} already mapped to service type: ${existingType}`,
        };
      }
    }

    // ── 3. Commit — all validation passed ─────────────────────────────

    const instance: ServiceInstance = { peerId, serviceType, serviceId, cmds };
    this.instances.set(serviceId, instance);
    this.peerToServiceId.set(peerId, serviceId);

    // Update cmd route table
    for (const cmd of cmds) {
      this.cmdRouteTable.set(cmd, serviceType);
    }

    // Update (or create) the consistent hash ring for this serviceType
    let ring = this.servicePools.get(serviceType);
    if (!ring) {
      ring = new ConsistentHashRing<string>();
      this.servicePools.set(serviceType, ring);
    }
    ring.addNode(peerId, peerId);

    return { code: 0, message: 'OK' };
  }

  // ── Unregistration ───────────────────────────────────────────────────

  /**
   * Unregister a backend service instance identified by its peerId.
   *
   * Cleanup steps:
   *  1. Remove the instance from `instances`.
   *  2. Remove the peerId from `peerToServiceId`.
   *  3. Remove the peerId from the serviceType's consistent hash ring.
   *  4. For each cmd the instance handled: if **no other instances** of
   *     the same serviceType remain, remove the cmd from the route table.
   *  5. If no instances of the serviceType remain at all, delete the
   *     hash ring from `servicePools`.
   *
   * If the peerId is not registered, this is a safe no-op.
   *
   * @param peerId - The TCP connection identifier to unregister
   */
  unregister(peerId: string): void {
    const serviceId = this.peerToServiceId.get(peerId);
    if (serviceId === undefined) {
      return; // Not registered — no-op
    }

    const instance = this.instances.get(serviceId);
    if (!instance) {
      // Defensive: should never happen if maps are consistent, but
      // clean up the reverse lookup anyway.
      this.peerToServiceId.delete(peerId);
      return;
    }

    const { serviceType, cmds } = instance;

    // ── 1-2. Remove from primary and reverse maps ─────────────────────
    this.instances.delete(serviceId);
    this.peerToServiceId.delete(peerId);

    // ── 3. Remove from hash ring ──────────────────────────────────────
    const ring = this.servicePools.get(serviceType);
    if (ring) {
      ring.removeNode(peerId);
    }

    // ── 4. Clean up cmd route table ───────────────────────────────────
    // Check if any other instances of the same serviceType still exist.
    const sameTypeRemaining = this.hasInstancesOfType(serviceType);

    if (!sameTypeRemaining) {
      // No instances left for this serviceType — remove all its cmd routes
      for (const cmd of cmds) {
        this.cmdRouteTable.delete(cmd);
      }

      // ── 5. Remove the now-empty pool ────────────────────────────────
      this.servicePools.delete(serviceType);
    }
  }

  // ── Query methods ────────────────────────────────────────────────────

  /**
   * Look up which service type handles the given command.
   *
   * @param cmd - A MsgType value
   * @returns The service type string, or undefined if no service handles this cmd
   */
  getServiceType(cmd: number): string | undefined {
    return this.cmdRouteTable.get(cmd);
  }

  /**
   * Get the consistent hash ring for a service type. The caller can then
   * use `ring.getNode(hashKey)` to pick a specific instance.
   *
   * @param serviceType - e.g. "lobby", "battle"
   * @returns The ConsistentHashRing of peerIds, or undefined if no instances exist
   */
  getServicePool(serviceType: string): ConsistentHashRing<string> | undefined {
    return this.servicePools.get(serviceType);
  }

  /**
   * Check whether a peer (TCP connection) is currently registered.
   *
   * @param peerId - The TCP connection identifier
   */
  isRegistered(peerId: string): boolean {
    return this.peerToServiceId.has(peerId);
  }

  /**
   * Return all currently registered peer IDs. Useful for broadcast
   * scenarios where the Gateway needs to fan out a message to every
   * backend service instance.
   *
   * @returns An array of peerId strings (snapshot — safe to iterate)
   */
  getAllPeerIds(): string[] {
    return Array.from(this.peerToServiceId.keys());
  }

  /**
   * Return all service types that currently have at least one registered
   * instance. Useful for routing lifecycle events (e.g. CLIENT_CONNECTED)
   * to exactly one instance per service type via consistent hashing.
   *
   * @returns An array of service type strings (snapshot — safe to iterate)
   */
  getAllServiceTypes(): string[] {
    return Array.from(this.servicePools.keys());
  }

  // ── Private helpers ──────────────────────────────────────────────────

  /**
   * Returns true if at least one registered instance has the given
   * serviceType. Used during unregister to decide whether cmd routes
   * should be cleaned up.
   */
  private hasInstancesOfType(serviceType: string): boolean {
    for (const instance of this.instances.values()) {
      if (instance.serviceType === serviceType) {
        return true;
      }
    }
    return false;
  }
}
