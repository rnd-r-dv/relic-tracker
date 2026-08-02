import { describe, it, expect } from 'vitest';
import { createBattle } from './setup';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const twoVsTwo = () => createBattle({
  id: 'b1', name: 'Skirmish',
  picks: [
    { characterId: 'monkey', team: 'player', slot: 1 },
    { characterId: 'tek-sniper', team: 'player', slot: 2 },
    { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
  ],
}, registry, 1000);

describe('createBattle', () => {
  it('builds combatants with slot-derived ids', () => {
    expect(twoVsTwo().combatants.map((c) => c.id)).toEqual(['p1', 'p2', 'e1', 'e2']);
  });

  it('seeds HP and starting charge from the character definitions', () => {
    const monkey = twoVsTwo().combatants[0];
    expect(monkey).toMatchObject({ hp: 120, maxHp: 120, ultCharge: 25, ultMax: 100, alive: true });
    expect(monkey.effects).toEqual([]);
    expect(monkey.cooldowns).toEqual({});
  });

  it('starts at round 1 with the first slot acting', () => {
    const battle = twoVsTwo();
    expect(battle.round).toBe(1);
    expect(battle.activeId).toBe('p1');
    expect(battle.createdAt).toBe(1000);
  });

  it('gives Kai the solo bonus when fighting alone', () => {
    const solo = createBattle({
      id: 'b2', name: 'Duel',
      picks: [
        { characterId: 'kai', team: 'player', slot: 1 },
        { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      ],
    }, registry, 0);
    expect(solo.combatants[0]).toMatchObject({ maxHp: 121, hp: 121, passiveFlags: { soloBonus: true } });
  });

  it('gives Kai the allied penalty when fighting with a partner', () => {
    const paired = createBattle({
      id: 'b3', name: 'Pair',
      picks: [
        { characterId: 'kai', team: 'player', slot: 1 },
        { characterId: 'monkey', team: 'player', slot: 2 },
        { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      ],
    }, registry, 0);
    expect(paired.combatants[0]).toMatchObject({ maxHp: 99, hp: 99, passiveFlags: { soloBonus: false } });
  });

  it('rejects duplicate slots on the same team', () => {
    expect(() => createBattle({
      id: 'b4', name: 'Bad',
      picks: [
        { characterId: 'monkey', team: 'player', slot: 1 },
        { characterId: 'kai', team: 'player', slot: 1 },
      ],
    }, registry, 0)).toThrow(/slot/i);
  });

  it('rejects an empty team', () => {
    expect(() => createBattle({
      id: 'b5', name: 'Bad',
      picks: [{ characterId: 'monkey', team: 'player', slot: 1 }],
    }, registry, 0)).toThrow(/team/i);
  });
});
