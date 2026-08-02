import { describe, it, expect } from 'vitest';
import {
  addEffect, setEffectStacks, removeEffect, decayEffect,
  removeDebuffs, dropEffectsFromDeadCaster, stacksOf,
} from './effects';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { Combatant } from './types';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const blank = (): Combatant => ({
  id: 'p1', characterId: 'monkey', team: 'player', slot: 1,
  hp: 120, maxHp: 120, ultCharge: 25, ultMax: 100,
  effects: [], cooldowns: {}, alive: true, passiveFlags: {},
});

describe('addEffect', () => {
  it('adds a new entry', () => {
    const c = addEffect(blank(), 'block', 2, null, registry);
    expect(c.effects).toEqual([{ effectId: 'block', stacks: 2, casterId: null }]);
  });

  it('merges into an existing entry', () => {
    const c = addEffect(addEffect(blank(), 'block', 2, null, registry), 'block', 1, null, registry);
    expect(stacksOf(c, 'block')).toBe(3);
  });

  it('clamps to maxStacks', () => {
    const c = addEffect(blank(), 'resonance', 9, 'p1', registry);
    expect(stacksOf(c, 'resonance')).toBe(5);
  });

  it('keeps caster-scoped effects from different casters apart', () => {
    let c = addEffect(blank(), 'marked', 2, 'e1', registry);
    c = addEffect(c, 'marked', 1, 'e2', registry);
    expect(c.effects).toHaveLength(2);
    expect(stacksOf(c, 'marked')).toBe(3);
  });

  it('does not leave a zero-stack entry behind', () => {
    const c = addEffect(blank(), 'block', 0, null, registry);
    expect(c.effects).toEqual([]);
  });
});

describe('decayEffect and setEffectStacks', () => {
  it('decays by one and keeps the remainder', () => {
    const c = decayEffect(addEffect(blank(), 'power-up', 2, null, registry), 'power-up', null, 1);
    expect(stacksOf(c, 'power-up')).toBe(1);
  });

  it('removes the entry once it hits zero', () => {
    const c = decayEffect(addEffect(blank(), 'power-up', 1, null, registry), 'power-up', null, 1);
    expect(c.effects).toEqual([]);
  });

  it('sets an exact stack count', () => {
    const c = setEffectStacks(addEffect(blank(), 'block', 1, null, registry), 'block', null, 3, registry);
    expect(stacksOf(c, 'block')).toBe(3);
  });
});

describe('removeEffect', () => {
  it('removes every stack of one effect from one caster', () => {
    let c = addEffect(blank(), 'marked', 2, 'e1', registry);
    c = addEffect(c, 'marked', 2, 'e2', registry);
    c = removeEffect(c, 'marked', 'e1');
    expect(stacksOf(c, 'marked')).toBe(2);
  });
});

describe('removeDebuffs', () => {
  it('removes whole debuff entries, oldest first, and never touches buffs', () => {
    let c = addEffect(blank(), 'power-up', 2, null, registry);
    c = addEffect(c, 'slippery', 1, null, registry);
    c = addEffect(c, 'tired', 1, null, registry);
    c = addEffect(c, 'disease', 3, null, registry);
    const purged = removeDebuffs(c, 2, registry);
    expect(purged.effects.map((e) => e.effectId)).toEqual(['power-up', 'disease']);
  });

  it('stops cleanly when there are fewer debuffs than requested', () => {
    const c = removeDebuffs(addEffect(blank(), 'slippery', 1, null, registry), 5, registry);
    expect(c.effects).toEqual([]);
  });
});

describe('dropEffectsFromDeadCaster', () => {
  it('removes Frenzy and Resonance from the dead caster only', () => {
    let c = addEffect(blank(), 'frenzy', 2, 'e1', registry);
    c = addEffect(c, 'resonance', 3, 'e1', registry);
    c = addEffect(c, 'marked', 1, 'e1', registry);
    c = addEffect(c, 'frenzy', 1, 'e2', registry);
    const after = dropEffectsFromDeadCaster(c, 'e1', registry);
    expect(after.effects).toEqual([
      { effectId: 'marked', stacks: 1, casterId: 'e1' },
      { effectId: 'frenzy', stacks: 1, casterId: 'e2' },
    ]);
  });
});
