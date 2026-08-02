import { describe, it, expect } from 'vitest';
import { reduce, type BattleAction } from './reducer';
import { createRegistry } from './registry';
import { stacksOf } from './effects';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { BattleState, Combatant } from './types';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const unit = (id: string, characterId: string, team: 'player' | 'enemy', slot: number, over: Partial<Combatant> = {}): Combatant => {
  const def = registry.character(characterId);
  return {
    id, characterId, team, slot,
    hp: def.maxHp, maxHp: def.maxHp, ultCharge: def.ultStart, ultMax: def.ultMax,
    effects: [], cooldowns: {}, alive: true, passiveFlags: {}, ...over,
  };
};

const base = (): BattleState => ({
  id: 'b1', name: 'test', round: 1, createdAt: 0, updatedAt: 0, activeId: 'p1',
  combatants: [
    unit('p1', 'monkey', 'player', 1),
    unit('p2', 'tek-sniper', 'player', 2),
    unit('e1', 'void-reaper', 'enemy', 1),
    unit('e2', 'ember-dragon', 'enemy', 2),
  ],
});

const at = (s: BattleState, id: string) => s.combatants.find((c) => c.id === id)!;
const run = (s: BattleState, ...actions: BattleAction[]) =>
  actions.reduce((acc, a) => reduce(acc, a, registry), s);

describe('damage', () => {
  it('subtracts HP and grants charge to both sides', () => {
    const after = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 35, sourceId: 'p1' }, registry);
    expect(at(after, 'e1').hp).toBe(55);
    expect(at(after, 'e1').ultCharge).toBe(31);
    expect(at(after, 'p1').ultCharge).toBe(31);
  });

  it('clamps at zero and marks the combatant defeated', () => {
    const after = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 999 }, registry);
    expect(at(after, 'e1').hp).toBe(0);
    expect(at(after, 'e1').alive).toBe(false);
  });

  it('charges from damage dealt, not overkill', () => {
    const low = reduce(base(), { type: 'setHp', combatantId: 'e1', hp: 6 }, registry);
    const after = reduce(low, { type: 'damage', combatantId: 'e1', amount: 15, sourceId: 'p1' }, registry);
    expect(at(after, 'e1').hp).toBe(0);
    expect(at(after, 'p1').ultCharge).toBe(25);
  });

  // Self-inflicted damage (a unit attributed as the source of damage to
  // itself) must pay charge out once, not twice. The unit already receives
  // the damage-taken charge as the target; adding the identical
  // damage-dealt grant on top would double it, which is why the source
  // selector in the detail sheet also excludes the target. This guard is
  // what makes the exclusion belt-and-braces rather than load-bearing.
  it('grants self-attributed damage charge once, not twice', () => {
    const attributed = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 35, sourceId: 'e1' }, registry);
    const unattributed = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 35 }, registry);
    expect(at(attributed, 'e1').ultCharge).toBe(at(unattributed, 'e1').ultCharge);
  });

  it('strips the dead combatant’s Frenzy and Resonance from everyone', () => {
    const seeded = run(base(),
      { type: 'addEffect', combatantId: 'p1', effectId: 'frenzy', stacks: 2, casterId: 'e1' },
      { type: 'addEffect', combatantId: 'p1', effectId: 'marked', stacks: 1, casterId: 'e1' },
    );
    const after = reduce(seeded, { type: 'damage', combatantId: 'e1', amount: 999 }, registry);
    expect(stacksOf(at(after, 'p1'), 'frenzy')).toBe(0);
    expect(stacksOf(at(after, 'p1'), 'marked')).toBe(1);
  });

  it('does not mutate the input state', () => {
    const before = base();
    reduce(before, { type: 'damage', combatantId: 'e1', amount: 10 }, registry);
    expect(at(before, 'e1').hp).toBe(90);
  });
});

describe('heal and revive', () => {
  it('clamps at max HP and charges the healer', () => {
    const hurt = reduce(base(), { type: 'damage', combatantId: 'p1', amount: 30 }, registry);
    const after = reduce(hurt, { type: 'heal', combatantId: 'p1', amount: 100, healerId: 'p2' }, registry);
    expect(at(after, 'p1').hp).toBe(120);
    expect(at(after, 'p2').ultCharge).toBe(35);
  });

  it('will not heal a defeated combatant', () => {
    const dead = reduce(base(), { type: 'damage', combatantId: 'p1', amount: 999 }, registry);
    const after = reduce(dead, { type: 'heal', combatantId: 'p1', amount: 50 }, registry);
    expect(at(after, 'p1').hp).toBe(0);
    expect(at(after, 'p1').alive).toBe(false);
  });

  it('revives with the given HP', () => {
    const dead = reduce(base(), { type: 'damage', combatantId: 'p1', amount: 999 }, registry);
    const after = reduce(dead, { type: 'setAlive', combatantId: 'p1', alive: true, hp: 48 }, registry);
    expect(at(after, 'p1')).toMatchObject({ alive: true, hp: 48 });
  });
});

describe('useAbility', () => {
  it('puts an ability on cooldown and grants 15 charge', () => {
    const after = reduce(base(), { type: 'useAbility', combatantId: 'p1', abilityId: 'tail-throw' }, registry);
    expect(at(after, 'p1').cooldowns['tail-throw']).toBe(3);
    expect(at(after, 'p1').ultCharge).toBe(40);
  });

  it('grants 10 charge for an m1 and no cooldown', () => {
    const after = reduce(base(), { type: 'useAbility', combatantId: 'p1', abilityId: 'punch' }, registry);
    expect(at(after, 'p1').cooldowns).toEqual({});
    expect(at(after, 'p1').ultCharge).toBe(35);
  });

  it('spends the whole charge bar on an ult', () => {
    const charged = reduce(base(), { type: 'setCharge', combatantId: 'p1', charge: 100 }, registry);
    const after = reduce(charged, { type: 'useAbility', combatantId: 'p1', abilityId: 'banana-minigun' }, registry);
    expect(at(after, 'p1').ultCharge).toBe(0);
  });
});

describe('endTurn', () => {
  it('applies every step then hands over to the next combatant', () => {
    const seeded = run(base(),
      { type: 'addEffect', combatantId: 'p1', effectId: 'power-up', stacks: 2, casterId: null },
      { type: 'useAbility', combatantId: 'p1', abilityId: 'tail-throw' },
    );
    const after = reduce(seeded, {
      type: 'endTurn',
      steps: [
        { kind: 'decay', combatantId: 'p1', effectId: 'power-up', casterId: null, by: 1, label: '' },
        { kind: 'cooldown', combatantId: 'p1', abilityId: 'tail-throw', by: 1, label: '' },
        { kind: 'damage', combatantId: 'p1', amount: 6, label: '' },
        { kind: 'removeDebuffs', combatantId: 'p1', count: 1, label: '' },
      ],
    }, registry);

    expect(stacksOf(at(after, 'p1'), 'power-up')).toBe(1);
    expect(at(after, 'p1').cooldowns['tail-throw']).toBe(2);
    expect(at(after, 'p1').hp).toBe(114);
    expect(after.activeId).toBe('e1');
    expect(after.round).toBe(1);
  });

  it('increments the round when the order wraps', () => {
    const onLast = { ...base(), activeId: 'e2' };
    const after = reduce(onLast, { type: 'endTurn', steps: [] }, registry);
    expect(after.activeId).toBe('p1');
    expect(after.round).toBe(2);
  });

  it('skips defeated combatants when handing over', () => {
    const dead = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 999 }, registry);
    const after = reduce(dead, { type: 'endTurn', steps: [] }, registry);
    expect(after.activeId).toBe('p2');
  });
});
