import { describe, it, expect, vi, beforeEach } from 'vitest';
import { casUpdate, casUpsert } from '../cas';
import type { CasUpdateOptions, CasUpsertOptions } from '../cas';
import type { SQL } from 'drizzle-orm';
import type { PgTable, PgColumn } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

// ---------------------------------------------------------------------------
// Mock helpers
// ---------------------------------------------------------------------------

/**
 * Creates a mock Drizzle `db` object with chainable update/insert methods.
 *
 * Usage:
 *   const { db, setUpdateRowCount, setInsertResult } = createMockDb();
 *   setUpdateRowCount(1);  // next db.update().set().where() resolves { rowCount: 1 }
 */
function createMockDb() {
  let updateRowCount = 0;

  // .where() is the terminal method of the update chain
  const whereFn = vi.fn(async () => ({ rowCount: updateRowCount }));
  // .set() returns an object with .where()
  const setFn = vi.fn(() => ({ where: whereFn }));
  // .update() returns an object with .set()
  const updateFn = vi.fn(() => ({ set: setFn }));

  // .values() is the terminal method of the insert chain
  const valuesFn = vi.fn(async () => ({ rowCount: 1 }));
  // .insert() returns an object with .values()
  const insertFn = vi.fn(() => ({ values: valuesFn }));

  const db = {
    update: updateFn,
    insert: insertFn,
  } as unknown as NodePgDatabase;

  return {
    db,
    updateFn,
    setFn,
    whereFn,
    insertFn,
    valuesFn,
    /** Set the rowCount that the next update chain will resolve with */
    setUpdateRowCount(n: number) { updateRowCount = n; },
  };
}

/** Minimal mock table object satisfying `PgTable & { version: PgColumn }` */
const mockTable = {
  version: {} as PgColumn,
} as PgTable & { version: PgColumn };

/** Placeholder SQL condition used for the `where` parameter */
const mockWhere = {} as SQL;

// ---------------------------------------------------------------------------
// Task 6.1: casUpdate
// ---------------------------------------------------------------------------

describe('casUpdate', () => {
  let mock: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    mock = createMockDb();
  });

  it('returns success with incremented version when rowCount is 1', async () => {
    const currentVersion = 3;
    mock.setUpdateRowCount(1);

    const result = await casUpdate({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion,
      set: { data: Buffer.from('hello') },
    });

    expect(result).toEqual({ success: true, newVersion: currentVersion + 1 });

    // Verify the ORM chain was invoked with correct arguments
    expect(mock.updateFn).toHaveBeenCalledWith(mockTable);
    expect(mock.setFn).toHaveBeenCalledWith(
      expect.objectContaining({ data: Buffer.from('hello'), version: currentVersion + 1 }),
    );
    expect(mock.whereFn).toHaveBeenCalledTimes(1);
  });

  it('returns failure when rowCount is 0 (version conflict)', async () => {
    const currentVersion = 5;
    mock.setUpdateRowCount(0);

    const result = await casUpdate({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion,
      set: { data: Buffer.from('conflict') },
    });

    expect(result).toEqual({ success: false, newVersion: 0 });
  });

  it('returns failure when rowCount is 0 (target record not found)', async () => {
    // Functionally identical to version conflict at the CAS level —
    // the WHERE clause does not match any row.
    const currentVersion = 1;
    mock.setUpdateRowCount(0);

    const result = await casUpdate({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion,
      set: { data: Buffer.from('missing') },
    });

    expect(result).toEqual({ success: false, newVersion: 0 });
  });

  it('treats undefined rowCount as 0 (defensive fallback)', async () => {
    // Simulate a driver that returns no rowCount property at all
    mock.whereFn.mockResolvedValueOnce({} as never);

    const result = await casUpdate({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion: 2,
      set: { data: Buffer.from('no-rowcount') },
    });

    expect(result).toEqual({ success: false, newVersion: 0 });
  });
});

// ---------------------------------------------------------------------------
// Task 6.2: casUpsert
// ---------------------------------------------------------------------------

describe('casUpsert', () => {
  let mock: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    mock = createMockDb();
  });

  it('performs INSERT and returns newVersion 1 when currentVersion is undefined', async () => {
    const result = await casUpsert({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion: undefined,
      values: { id: 1n, data: Buffer.from('new-player') },
      set: { data: Buffer.from('new-player') },
    });

    expect(result).toEqual({ success: true, newVersion: 1 });

    // insert chain should be called
    expect(mock.insertFn).toHaveBeenCalledWith(mockTable);
    expect(mock.valuesFn).toHaveBeenCalledWith({ id: 1n, data: Buffer.from('new-player') });

    // update chain should NOT be called
    expect(mock.updateFn).not.toHaveBeenCalled();
  });

  it('performs INSERT and returns newVersion 1 when currentVersion is 0', async () => {
    const result = await casUpsert({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion: 0,
      values: { id: 2n, data: Buffer.from('new') },
      set: { data: Buffer.from('new') },
    });

    expect(result).toEqual({ success: true, newVersion: 1 });
    expect(mock.insertFn).toHaveBeenCalledTimes(1);
    expect(mock.updateFn).not.toHaveBeenCalled();
  });

  it('performs CAS UPDATE and succeeds when currentVersion matches', async () => {
    const currentVersion = 7;
    mock.setUpdateRowCount(1);

    const result = await casUpsert({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion,
      values: { id: 3n, data: Buffer.from('existing') },
      set: { data: Buffer.from('updated') },
    });

    expect(result).toEqual({ success: true, newVersion: currentVersion + 1 });

    // Should use update chain, not insert
    expect(mock.updateFn).toHaveBeenCalledWith(mockTable);
    expect(mock.insertFn).not.toHaveBeenCalled();
  });

  it('returns failure when CAS UPDATE detects version conflict', async () => {
    const currentVersion = 4;
    mock.setUpdateRowCount(0);

    const result = await casUpsert({
      db: mock.db,
      table: mockTable,
      where: mockWhere,
      currentVersion,
      values: { id: 4n, data: Buffer.from('stale') },
      set: { data: Buffer.from('stale-update') },
    });

    expect(result).toEqual({ success: false, newVersion: 0 });
    expect(mock.updateFn).toHaveBeenCalledTimes(1);
    expect(mock.insertFn).not.toHaveBeenCalled();
  });
});
