import type { EntityTable, Table } from 'dexie';
import type { OasisDatabase } from './schema';
import type { RecordMetadata } from '@/types/entities';

export async function requireSpace(database: OasisDatabase, spaceId: string) {
  const space = await database.spaces.get(spaceId);
  if (!space || space.deletedAt !== undefined) {
    throw new Error('This space is unavailable.');
  }
}

export async function requireOwnedRecord<
  T extends RecordMetadata & { spaceId: string },
>(
  table: Pick<Table<T, string>, 'get'>,
  id: string,
  spaceId: string,
  label: string,
): Promise<T> {
  const record = await table.get(id);
  if (!record || record.spaceId !== spaceId || record.deletedAt !== undefined) {
    throw new Error(`This ${label} is no longer available.`);
  }
  return record;
}

export async function requireUniqueName<
  T extends RecordMetadata & { spaceId: string; name: string },
>(
  table: EntityTable<T, 'id'>,
  spaceId: string,
  name: string,
  id: string | undefined,
  label: string,
) {
  const duplicate = await table
    .where('spaceId')
    .equals(spaceId)
    .filter(
      (record) =>
        record.deletedAt === undefined &&
        record.id !== id &&
        record.name.toLowerCase() === name.toLowerCase(),
    )
    .first();
  if (duplicate) throw new Error(`A ${label} with this name already exists.`);
}

export function activeInSpace<
  T extends RecordMetadata & { spaceId: string },
  TInsert,
>(table: Table<T, string, TInsert>, spaceId: string) {
  return table
    .where('spaceId')
    .equals(spaceId)
    .filter((record) => record.deletedAt === undefined);
}

/**
 * Returns the archive records to write: missing ones, and deleted ones as
 * `revive` brings them back. Throws when an existing ID belongs to another
 * space or another parent.
 */
export async function newArchiveRecords<
  T extends RecordMetadata & { spaceId: string },
  TInsert,
>(
  table: Table<T, string, TInsert>,
  records: T[],
  spaceId: string,
  message: string,
  sameParent: (existing: T, record: T) => boolean = () => true,
  revive: (deleted: T, record: T) => T = (_deleted, record) => record,
): Promise<T[]> {
  const existing = await table.bulkGet(records.map((record) => record.id));
  return records.flatMap((record, index) => {
    const found = existing[index];
    if (!found) return [record];
    if (found.spaceId !== spaceId) throw new Error(message);
    if (found.deletedAt !== undefined)
      return [
        {
          ...revive(found, record),
          // Newer than the deletion, so the return is the latest change.
          updatedAt: Math.max(Date.now(), found.updatedAt + 1),
        },
      ];
    if (!sameParent(found, record)) throw new Error(message);
    return [];
  });
}

/** Reads a per-space record that may not exist yet; throws when the ID belongs to another space or a deleted record. */
export async function findSpaceRecord<
  T extends RecordMetadata & { spaceId: string },
>(
  table: Pick<Table<T, string>, 'get'>,
  id: string,
  spaceId: string,
  message: string,
): Promise<T | undefined> {
  const record = await table.get(id);
  if (record && (record.spaceId !== spaceId || record.deletedAt !== undefined))
    throw new Error(message);
  return record;
}
