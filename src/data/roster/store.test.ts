import { beforeEach, describe, expect, test } from 'vitest';
import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { DB_NAME } from '../db';
import { loadRoster, saveRoster } from './store';
import { BUILTIN_CHARACTERS } from '../builtins/characters';
import { BUILTIN_EFFECTS } from '../builtins/effects';
import type { RosterData } from '../../domain/roster';

beforeEach(async () => {
  await deleteDB(DB_NAME);
});

describe('roster store', () => {
  test('seeds from the builtins on first run', async () => {
    const roster = await loadRoster();
    expect(roster.characters.map((c) => c.id)).toEqual(BUILTIN_CHARACTERS.map((c) => c.id));
    expect(roster.effects.map((e) => e.id)).toEqual(BUILTIN_EFFECTS.map((e) => e.id));
  });

  test('round-trips a saved roster', async () => {
    const seeded = await loadRoster();
    const edited: RosterData = {
      ...seeded,
      characters: seeded.characters.map((c) => (c.id === 'monkey' ? { ...c, maxHp: 999 } : c)),
    };
    await saveRoster(edited);
    expect((await loadRoster()).characters.find((c) => c.id === 'monkey')!.maxHp).toBe(999);
  });

  test('the seed is not re-applied over an edit', async () => {
    const seeded = await loadRoster();
    await saveRoster({ ...seeded, characters: [seeded.characters[0]!] });
    expect((await loadRoster()).characters).toHaveLength(1);
  });

  test('refuses to persist an invalid roster', async () => {
    const seeded = await loadRoster();
    await expect(saveRoster({ ...seeded, characters: [] }))
      .rejects.toThrow('The roster needs at least one character.');
    // The stored roster is untouched by the rejected write.
    expect((await loadRoster()).characters.length).toBe(BUILTIN_CHARACTERS.length);
  });
});
