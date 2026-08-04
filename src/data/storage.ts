import { BATTLES, META, QUARANTINE, db } from './db';
import { SCHEMA_VERSION } from '../domain/version';
import type { BattleSession } from '../domain/session';
import type { RosterData } from '../domain/roster';
import { BUILTIN_CHARACTERS } from './builtins/characters';
import { BUILTIN_EFFECTS } from './builtins/effects';

export { DB_NAME } from './db';

interface BattleRecord {
  id: string;
  name: string;
  updatedAt: number;
  round: number;
  schemaVersion: number;
  initial: BattleSession['initial'];
  actions: BattleSession['actions'];
  /** Absent on version-1 records; supplied by migration on read. */
  roster?: RosterData;
}

export interface SaveSummary {
  id: string;
  name: string;
  updatedAt: number;
  round: number;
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
    roster: session.roster,
  };
  await (await db()).put(BATTLES, record);
}

const hasRoster = (value: unknown): value is RosterData => {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Partial<RosterData>;
  return Array.isArray(r.characters) && Array.isArray(r.effects);
};

/**
 * Structural check, deliberately version-tolerant.
 *
 * A record that fails this is quarantined and deleted, so version 1 must be
 * accepted here: those are real saved battles from v0.1.0 and v0.2.0, and
 * they are migrated on read rather than thrown away. Only the roster
 * requirement varies by version.
 */
function isValid(record: unknown): record is BattleRecord {
  if (typeof record !== 'object' || record === null) return false;
  const r = record as Partial<BattleRecord>;
  if (r.schemaVersion !== 1 && r.schemaVersion !== SCHEMA_VERSION) return false;
  if (r.schemaVersion === SCHEMA_VERSION && !hasRoster(r.roster)) return false;
  return (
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

  // A version-1 record was played against the builtins, because that is all
  // there was. Adopting them as its snapshot is not a guess — it is exactly
  // what that battle was played under.
  const roster: RosterData = record.roster
    ?? { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };

  if (record.schemaVersion !== SCHEMA_VERSION) {
    await database.put(BATTLES, { ...record, schemaVersion: SCHEMA_VERSION, roster });
  }

  return { initial: record.initial, actions: record.actions, undone: [], roster };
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

/** Test seam: reads the stored record without validation or migration. */
export async function _readRawForTests(id: string): Promise<unknown> {
  return (await db()).get(BATTLES, id);
}
