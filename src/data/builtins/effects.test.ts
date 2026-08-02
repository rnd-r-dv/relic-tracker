import { describe, it, expect } from 'vitest';
import { BUILTIN_EFFECTS } from './effects';

const byId = (id: string) => BUILTIN_EFFECTS.find((e) => e.id === id);

describe('built-in effects', () => {
  it('ships all sixteen wiki effects with unique ids', () => {
    expect(BUILTIN_EFFECTS).toHaveLength(16);
    expect(new Set(BUILTIN_EFFECTS.map((e) => e.id)).size).toBe(16);
  });

  it('caps Resonance at five stacks and drops it when its caster dies', () => {
    const resonance = byId('resonance');
    expect(resonance?.maxStacks).toBe(5);
    expect(resonance?.removedWhenCasterDies).toBe(true);
    expect(resonance?.casterScoped).toBe(true);
  });

  it('exempts the two character-specific effects from stack decay', () => {
    expect(byId('resonance')?.decaysOnTurnStart).toBe(false);
    expect(byId('factory-new')?.decaysOnTurnStart).toBe(false);
    expect(byId('block')?.decaysOnTurnStart).toBe(true);
  });

  it('makes Factory New undispellable', () => {
    expect(byId('factory-new')?.dispellable).toBe(false);
  });

  it('scopes Marked to the caster who applied it', () => {
    expect(byId('marked')?.casterScoped).toBe(true);
  });

  it('classifies buffs and debuffs', () => {
    expect(byId('block')?.kind).toBe('buff');
    expect(byId('tired')?.kind).toBe('debuff');
    expect(byId('disease')?.kind).toBe('debuff');
  });
});
