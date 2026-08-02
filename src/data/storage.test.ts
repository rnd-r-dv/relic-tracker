import { describe, it, expect, beforeEach, vi } from 'vitest';
import { deleteDB, openDB } from 'idb';
import {
  DB_NAME, saveSession, loadSession, listSaves, deleteSave,
  setLastOpened, getLastOpened, listQuarantine, _writeRawForTests,
} from './storage';
import { createSession } from '../domain/session';
import { createBattle } from '../domain/setup';
import { createRegistry } from '../domain/registry';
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
}, registry, 0));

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
