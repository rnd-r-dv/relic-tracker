import { describe, it, expect } from 'vitest';
import {
  createSession, apply, undo, redo, canUndo, canRedo, replay, currentState,
} from './session';
import { createBattle } from './setup';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { RosterData } from './roster';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);
const roster: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };

const start = () => createSession(createBattle({
  id: 'b1', name: 'Skirmish',
  picks: [
    { characterId: 'monkey', team: 'player', slot: 1 },
    { characterId: 'tek-sniper', team: 'player', slot: 2 },
    { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
  ],
}, registry, 0), roster);

const hpOf = (session: ReturnType<typeof start>, id: string) =>
  currentState(session).combatants.find((c) => c.id === id)!.hp;

describe('undo and redo', () => {
  it('derives state by replaying recorded actions', () => {
    const s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 35, sourceId: 'p1' });
    expect(hpOf(s, 'e1')).toBe(55);
  });

  it('steps back and forward through history', () => {
    let s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 35 });
    s = apply(s, { type: 'damage', combatantId: 'e1', amount: 20 });
    expect(hpOf(s, 'e1')).toBe(35);

    s = undo(s);
    expect(hpOf(s, 'e1')).toBe(55);
    expect(canRedo(s)).toBe(true);

    s = redo(s);
    expect(hpOf(s, 'e1')).toBe(35);
  });

  it('reproduces state exactly after a full undo cycle', () => {
    let s = start();
    const before = currentState(s);
    s = apply(s, { type: 'useAbility', combatantId: 'p1', abilityId: 'tail-throw' });
    s = apply(s, { type: 'endTurn', steps: [] });
    s = undo(undo(s));
    expect(currentState(s)).toEqual(before);
  });

  it('drops the redo stack once a new action is recorded', () => {
    let s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 35 });
    s = undo(s);
    s = apply(s, { type: 'damage', combatantId: 'e1', amount: 10 });
    expect(canRedo(s)).toBe(false);
    expect(hpOf(s, 'e1')).toBe(80);
  });

  it('is a no-op at the ends of the history', () => {
    const s = start();
    expect(canUndo(s)).toBe(false);
    expect(undo(s)).toEqual(s);
    expect(redo(s)).toEqual(s);
  });
});

describe('battle log', () => {
  it('describes actions in plain language with the round they happened in', () => {
    let s = apply(start(), { type: 'useAbility', combatantId: 'p1', abilityId: 'banana-throw' });
    s = apply(s, { type: 'damage', combatantId: 'e1', amount: 20, sourceId: 'p1' });
    s = apply(s, { type: 'addEffect', combatantId: 'e1', effectId: 'slippery', stacks: 1, casterId: 'p1' });
    s = apply(s, { type: 'endTurn', steps: [] });

    expect(replay(s).log).toEqual([
      { index: 0, round: 1, text: 'Monkey uses Banana Throw' },
      { index: 1, round: 1, text: 'Monkey deals 20 damage to Void Reaper' },
      { index: 2, round: 1, text: 'Void Reaper suffers Slippery ×1' },
      { index: 3, round: 1, text: 'Monkey ends their turn' },
    ]);
  });

  it('describes defeats and revivals', () => {
    let s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 999 });
    s = apply(s, { type: 'setAlive', combatantId: 'e1', alive: true, hp: 36 });
    const texts = replay(s).log.map((l) => l.text);
    expect(texts).toEqual(['Void Reaper takes 999 damage', 'Void Reaper is revived at 36 HP']);
  });
});

describe('roster snapshots', () => {
  // A roster that DIFFERS from the builtins, which is the whole point: every
  // other session in this suite snapshots the builtins, so none of them can
  // tell a snapshot read apart from a live-roster read. Banana Throw costs 9
  // turns here and 2 in the builtins.
  const edited: RosterData = {
    characters: BUILTIN_CHARACTERS.map((c) => (c.id === 'monkey'
      ? { ...c, abilities: c.abilities.map((a) => (a.id === 'banana-throw' ? { ...a, cooldown: 9 } : a)) }
      : c)),
    effects: BUILTIN_EFFECTS,
  };

  const startEdited = () => createSession(createBattle({
    id: 'b2', name: 'Edited',
    picks: [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ],
  }, createRegistry(edited.characters, edited.effects), 0), edited);

  it('replays using the snapshot definitions, not the builtins', () => {
    const s = apply(startEdited(), { type: 'useAbility', combatantId: 'p1', abilityId: 'banana-throw' });
    expect(currentState(s).combatants.find((c) => c.id === 'p1')!.cooldowns['banana-throw']).toBe(9);
  });

  it('describes the log with the snapshot names, not the builtin ones', () => {
    const renamed: RosterData = {
      characters: edited.characters.map((c) => (c.id === 'monkey' ? { ...c, name: 'Gorilla' } : c)),
      effects: edited.effects,
    };
    const battle = createBattle({
      id: 'b3', name: 'Renamed',
      picks: [
        { characterId: 'monkey', team: 'player', slot: 1 },
        { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      ],
    }, createRegistry(renamed.characters, renamed.effects), 0);

    const s = apply(createSession(battle, renamed),
      { type: 'damage', combatantId: 'e1', amount: 10, sourceId: 'p1' });

    expect(replay(s).log[0]!.text).toBe('Gorilla deals 10 damage to Void Reaper');
  });
});
