import { describe, it, expect } from 'vitest';
import { proposeTurnStart } from './turnStart';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { ActiveEffect, BattleState, Combatant } from './types';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const unit = (over: Partial<Combatant> = {}): Combatant => ({
  id: 'p1', characterId: 'monkey', team: 'player', slot: 1,
  hp: 120, maxHp: 120, ultCharge: 25, ultMax: 100,
  effects: [], cooldowns: {}, alive: true, passiveFlags: {}, ...over,
});

const state = (c: Combatant): BattleState => ({
  id: 'b1', name: 'test', combatants: [c], activeId: c.id,
  round: 1, createdAt: 0, updatedAt: 0,
});

const eff = (effectId: string, stacks: number): ActiveEffect => ({ effectId, stacks, casterId: null });

describe('proposeTurnStart', () => {
  it('proposes one decay step per decaying effect', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('power-up', 2), eff('slippery', 1)] })), 'p1', registry);
    expect(steps.filter((s) => s.kind === 'decay')).toEqual([
      { kind: 'decay', combatantId: 'p1', effectId: 'power-up', casterId: null, by: 1, label: 'Power Up ×2 → ×1' },
      { kind: 'decay', combatantId: 'p1', effectId: 'slippery', casterId: null, by: 1, label: 'Slippery ×1 → removed' },
    ]);
  });

  it('proposes one cooldown step per ability still cooling down', () => {
    const steps = proposeTurnStart(state(unit({ cooldowns: { 'tail-throw': 2, empower: 0 } })), 'p1', registry);
    expect(steps.filter((s) => s.kind === 'cooldown')).toEqual([
      { kind: 'cooldown', combatantId: 'p1', abilityId: 'tail-throw', by: 1, label: 'Tail Throw ready in 1' },
    ]);
  });

  it('computes Disease damage from post-decay stacks at 5% of max HP', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('disease', 2)] })), 'p1', registry);
    expect(steps.find((s) => s.kind === 'damage')).toEqual({
      kind: 'damage', combatantId: 'p1', amount: 6, label: 'Disease ×1 → 6 damage',
    });
  });

  it('omits Disease damage when the last stack decays away', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('disease', 1)] })), 'p1', registry);
    expect(steps.some((s) => s.kind === 'damage')).toBe(false);
  });

  it('resolves Purify on pre-decay stacks, two debuffs per stack', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('purify', 2), eff('tired', 3)] })), 'p1', registry);
    expect(steps[0]).toEqual({
      kind: 'removeDebuffs', combatantId: 'p1', count: 4, label: 'Purify ×2 → removes 4 debuffs',
    });
  });

  it('lets Purify strip a debuff before it decays', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('purify', 1), eff('tired', 3)] })), 'p1', registry);
    expect(steps.map((s) => s.label)).toEqual([
      'Purify ×1 → removes 2 debuffs',
      'Purify ×1 → removed',
    ]);
  });

  it('lets Purify strip Disease before it ticks', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('disease', 3), eff('purify', 2)] })), 'p1', registry);
    expect(steps.some((s) => s.kind === 'damage')).toBe(false);
  });

  it('orders steps debuff removal, decay, cooldown, then damage', () => {
    const steps = proposeTurnStart(
      state(unit({
        effects: [eff('tired', 1), eff('slippery', 1), eff('purify', 1), eff('disease', 3)],
        cooldowns: { 'tail-throw': 2 },
      })),
      'p1', registry,
    );
    expect(steps.map((s) => s.kind)).toEqual(['removeDebuffs', 'decay', 'decay', 'cooldown', 'damage']);
    expect(steps.at(-1)).toEqual({
      kind: 'damage', combatantId: 'p1', amount: 12, label: 'Disease ×2 → 12 damage',
    });
  });

  it('returns nothing for a clean combatant', () => {
    expect(proposeTurnStart(state(unit()), 'p1', registry)).toEqual([]);
  });
});
