import { openDB, type IDBPDatabase } from 'idb';
import { SCHEMA_VERSION } from '../domain/version';
import type { BattleSession } from '../domain/session';

export const DB_NAME = 'relicfighter';
const DB_VERSION = 1;
const BATTLES = 'battles';
const QUARANTINE = 'quarantine';
const META = 'meta';

interface BattleRecord {
  id: string;
  name: string;
  updatedAt: number;
  round: number;
  schemaVersion: number;
  initial: BattleSession['initial'];
  actions: BattleSession['actions'];
}

export interface SaveSummary {
  id: string;
  name: string;
  updatedAt: number;
  round: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(BATTLES)) database.createObjectStore(BATTLES, { keyPath: 'id' });
        if (!database.objectStoreNames.contains(QUARANTINE)) database.createObjectStore(QUARANTINE, { keyPath: 'id' });
        if (!database.objectStoreNames.contains(META)) database.createObjectStore(META);
      },
    }).then((database) => {
      // Close on external delete/upgrade attempts (e.g. `deleteDB` in tests) so
      // they can proceed instead of blocking forever on this open connection.
      database.onversionchange = () => {
        database.close();
        dbPromise = null;
      };
      return database;
    }).catch((error: unknown) => {
      // Don't cache a failed open — a transient failure (quota, browser storage
      // restrictions, etc.) must not permanently poison every later call.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export async function saveSession(
  session: BattleSession, meta: { round: number }, now: number = Date.now(),
): Promise<void> {
  const record: BattleRecord = {
    id: session.initial.id,
    name: session.initial.name,
    updatedAt: now,
    round: meta.round,
    schemaVersion: SCHEMA_VERSION,
    initial: session.initial,
    actions: session.actions,
  };
  await (await db()).put(BATTLES, record);
}

function isValid(record: unknown): record is BattleRecord {
  if (typeof record !== 'object' || record === null) return false;
  const r = record as Partial<BattleRecord>;
  return (
    r.schemaVersion === SCHEMA_VERSION &&
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    Array.isArray(r.actions) &&
    typeof r.initial === 'object' && r.initial !== null &&
    Array.isArray((r.initial as { combatants?: unknown }).combatants)
  );
}

export async function loadSession(id: string): Promise<BattleSession | null> {
  const database = await db();
  const record = await database.get(BATTLES, id);
  if (record === undefined) return null;

  if (!isValid(record)) {
    await database.put(QUARANTINE, { id, payload: record });
    await database.delete(BATTLES, id);
    return null;
  }

  return { initial: record.initial, actions: record.actions, undone: [] };
}

export async function listSaves(): Promise<SaveSummary[]> {
  const records: BattleRecord[] = await (await db()).getAll(BATTLES);
  return records
    .filter(isValid)
    .map(({ id, name, updatedAt, round }) => ({ id, name, updatedAt, round }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteSave(id: string): Promise<void> {
  await (await db()).delete(BATTLES, id);
}

export async function setLastOpened(id: string): Promise<void> {
  await (await db()).put(META, id, 'lastOpened');
}

/**
 * Forgets which battle to auto-resume on boot. The battle record itself is
 * untouched — this only stops the next launch from walking back into a
 * battle the player deliberately stepped out of.
 */
export async function clearLastOpened(): Promise<void> {
  await (await db()).delete(META, 'lastOpened');
}

export async function getLastOpened(): Promise<string | null> {
  return (await (await db()).get(META, 'lastOpened')) ?? null;
}

export async function listQuarantine(): Promise<{ id: string; payload: unknown }[]> {
  return (await db()).getAll(QUARANTINE);
}

/** Test seam: writes an unvalidated record so quarantine behaviour can be exercised. */
export async function _writeRawForTests(id: string, payload: unknown): Promise<void> {
  await (await db()).put(BATTLES, { ...(payload as object), id });
}
