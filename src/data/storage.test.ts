import { describe, it, expect, beforeEach, vi } from 'vitest';
import { deleteDB, openDB } from 'idb';
import {
  DB_NAME, saveSession, loadSession, listSaves, deleteSave,
  setLastOpened, getLastOpened, listQuarantine, _writeRawForTests,
  _readRawForTests,
} from './storage';
import { createSession, currentState } from '../domain/session';
import { createBattle } from '../domain/setup';
import { createRegistry } from '../domain/registry';
import { SCHEMA_VERSION } from '../domain/version';
import { BUILTIN_CHARACTERS } from './builtins/characters';
import { BUILTIN_EFFECTS } from './builtins/effects';

// Wrap `idb`'s `openDB` in a mock (default behaviour delegates to the real
// implementation) so a single test can force one open attempt to fail, to
// exercise the retry-after-failed-open path without touching every other test.
vi.mock('idb', async (importOriginal) => {
  const actual = await importOriginal<typeof import('idb')>();
  return { ...actual, openDB: vi.fn(actual.openDB) };
});

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const session = (id: string, name: string) => createSession(createBattle({
  id, name,
  picks: [
    { characterId: 'monkey', team: 'player', slot: 1 },
    { characterId: 'void-reaper', team: 'enemy', slot: 1 },
  ],
}, registry, 0), { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS });

beforeEach(async () => {
  await deleteDB(DB_NAME);
});

describe('saving and loading', () => {
  it('round-trips a session', async () => {
    const original = session('b1', 'Skirmish');
    await saveSession(original, { round: 1 }, 100);
    expect(await loadSession('b1')).toEqual(original);
  });

  it('returns null for an unknown id', async () => {
    expect(await loadSession('nope')).toBeNull();
  });

  it('lists saves newest first', async () => {
    await saveSession(session('b1', 'First'), { round: 1 }, 100);
    await saveSession(session('b2', 'Second'), { round: 3 }, 200);
    expect(await listSaves()).toEqual([
      { id: 'b2', name: 'Second', updatedAt: 200, round: 3 },
      { id: 'b1', name: 'First', updatedAt: 100, round: 1 },
    ]);
  });

  it('deletes a save', async () => {
    await saveSession(session('b1', 'First'), { round: 1 }, 100);
    await deleteSave('b1');
    expect(await listSaves()).toEqual([]);
  });

  it('remembers the last opened battle', async () => {
    expect(await getLastOpened()).toBeNull();
    await setLastOpened('b1');
    expect(await getLastOpened()).toBe('b1');
  });
});

describe('quarantine', () => {
  it('quarantines a record from a newer schema instead of loading it', async () => {
    await _writeRawForTests('b9', { id: 'b9', name: 'Future', schemaVersion: 999, initial: {}, actions: [] });
    expect(await loadSession('b9')).toBeNull();
    expect(await listQuarantine()).toEqual([
      { id: 'b9', payload: { id: 'b9', name: 'Future', schemaVersion: 999, initial: {}, actions: [] } },
    ]);
  });

  it('quarantines a structurally broken record', async () => {
    await _writeRawForTests('b8', { id: 'b8', schemaVersion: 1, actions: 'not-an-array' });
    expect(await loadSession('b8')).toBeNull();
    expect((await listQuarantine()).map((q) => q.id)).toEqual(['b8']);
  });

  it('removes the broken record from the save list', async () => {
    await _writeRawForTests('b7', { id: 'b7', schemaVersion: 999 });
    await loadSession('b7');
    expect(await listSaves()).toEqual([]);
  });
});

describe('resilience', () => {
  it('retries after a failed open instead of caching the rejection', async () => {
    vi.mocked(openDB).mockImplementationOnce(() => Promise.reject(new Error('open failed')));

    await expect(saveSession(session('b6', 'Retry'), { round: 1 }, 1)).rejects.toThrow('open failed');

    // The failed open must not be cached: a later call should retry and succeed.
    await saveSession(session('b6', 'Retry'), { round: 1 }, 1);
    expect(await loadSession('b6')).toEqual(session('b6', 'Retry'));
  });
});

describe('migration from schema version 1', () => {
  const picks = [
    { characterId: 'monkey', team: 'player' as const, slot: 1 },
    { characterId: 'void-reaper', team: 'enemy' as const, slot: 1 },
  ];

  it('adopts the builtins as the snapshot and keeps the battle', async () => {
    const battle = createBattle({ id: 'old', name: 'Old battle', picks }, registry, 0);
    // A record exactly as v0.2.0 wrote it: version 1, no roster field.
    await _writeRawForTests('old', {
      id: 'old', name: 'Old battle', updatedAt: 1, round: 1, schemaVersion: 1,
      initial: battle, actions: [{ type: 'damage', combatantId: 'p1', amount: 10, sourceId: null }],
    });

    const loaded = await loadSession('old');
    expect(loaded).not.toBeNull();
    expect(loaded!.roster.characters.map((c) => c.id)).toEqual(BUILTIN_CHARACTERS.map((c) => c.id));

    // It replays, and it replays to the same state it always did.
    expect(currentState(loaded!).combatants.find((c) => c.id === 'p1')!.hp)
      .toBe(battle.combatants.find((c) => c.id === 'p1')!.hp - 10);

    // It was migrated, not quarantined.
    expect(await listQuarantine()).toEqual([]);
    expect((await listSaves()).map((s) => s.id)).toContain('old');
  });

  it('rewrites the record at the current version so the migration runs once', async () => {
    const battle = createBattle({ id: 'old', name: 'Old battle', picks }, registry, 0);
    await _writeRawForTests('old', {
      id: 'old', name: 'Old battle', updatedAt: 1, round: 1, schemaVersion: 1,
      initial: battle, actions: [],
    });
    await loadSession('old');
    const raw = await _readRawForTests('old') as { schemaVersion: number; roster: unknown };
    expect(raw.schemaVersion).toBe(SCHEMA_VERSION);
    expect(raw.roster).toBeDefined();
  });

  it('still quarantines a genuinely broken record', async () => {
    await _writeRawForTests('junk', { id: 'junk', schemaVersion: 1, name: 'Junk' });
    expect(await loadSession('junk')).toBeNull();
    expect((await listQuarantine()).map((q) => q.id)).toEqual(['junk']);
  });
});
