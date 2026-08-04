import { describe, it, expect, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from './BattleProvider';
import { DB_NAME, saveSession, setLastOpened } from '../../data/storage';
import { createSession } from '../../domain/session';
import { createBattle } from '../../domain/setup';
import { createRegistry } from '../../domain/registry';
import { BUILTIN_CHARACTERS } from '../../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';
import type { RosterData } from '../../domain/roster';

// Its own file on purpose. This test seeds the database *before* mounting, and
// sharing a file with the main BattleProvider suite made its `deleteDB` hook
// block on a connection an earlier test still held — a five-second timeout
// that says nothing about the behaviour under test.

const ROSTER: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };
const PICKS = [
  { characterId: 'monkey', team: 'player' as const, slot: 1 },
  { characterId: 'void-reaper', team: 'enemy' as const, slot: 1 },
];

let control: ReturnType<typeof useBattle>;

function Probe() {
  control = useBattle();
  return <span data-testid="name">{control.state?.name ?? 'none'}</span>;
}

beforeEach(async () => { await deleteDB(DB_NAME); });

describe('boot-time auto-resume', () => {
  it('does not replace a battle started while the resume read was in flight', async () => {
    // A battle on disk, and a pointer telling boot to resume it.
    const stored = createSession(
      createBattle({ id: 'stored', name: 'Stored battle', picks: PICKS },
        createRegistry(ROSTER.characters, ROSTER.effects), 0),
      ROSTER,
    );
    await saveSession(stored, { round: 1 }, 0);
    await setLastOpened('stored');

    render(<BattleProvider><Probe /></BattleProvider>);

    // The player starts a new battle before `getLastOpened` and `loadSession`
    // have come back.
    act(() => { control.startBattle('Skirmish', PICKS, ROSTER); });
    expect(control.state!.id).not.toBe('stored');

    // Now let the in-flight resume settle. It must find a session already
    // there and leave it alone: overwriting would discard the new battle and
    // every action taken in it since.
    await act(async () => { await new Promise((r) => setTimeout(r, 60)); });

    expect(control.state!.name).toBe('Skirmish');
    expect(control.state!.id).not.toBe('stored');
  });
});
