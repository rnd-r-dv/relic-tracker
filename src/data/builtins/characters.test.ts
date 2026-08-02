import { describe, it, expect } from 'vitest';
import { BUILTIN_CHARACTERS } from './characters';
import { BUILTIN_EFFECTS } from './effects';
import { createRegistry } from '../../domain/registry';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

describe('built-in characters', () => {
  it('ships the six wiki characters', () => {
    expect(BUILTIN_CHARACTERS.map((c) => c.id).sort()).toEqual(
      ['ember-dragon', 'invisileech', 'kai', 'monkey', 'tek-sniper', 'void-reaper'],
    );
  });

  it('gives every character an m1, an ult, and at least three abilities', () => {
    for (const c of BUILTIN_CHARACTERS) {
      expect(c.abilities.filter((a) => a.kind === 'm1')).toHaveLength(1);
      expect(c.abilities.filter((a) => a.kind === 'ult')).toHaveLength(1);
      expect(c.abilities.filter((a) => a.kind === 'ability').length).toBeGreaterThanOrEqual(3);
    }
  });

  it('uses the documented HP values', () => {
    const hp = Object.fromEntries(BUILTIN_CHARACTERS.map((c) => [c.id, c.maxHp]));
    expect(hp).toEqual({
      'tek-sniper': 100, monkey: 120, invisileech: 100,
      'void-reaper': 90, kai: 110, 'ember-dragon': 130,
    });
  });

  it('starts every character at 25 of 100 charge', () => {
    for (const c of BUILTIN_CHARACTERS) {
      expect(c.ultMax).toBe(100);
      expect(c.ultStart).toBe(25);
    }
  });

  it('only references effect ids that exist', () => {
    for (const c of BUILTIN_CHARACTERS) {
      for (const a of c.abilities) {
        for (const e of a.appliesEffects) {
          expect(() => registry.effect(e.effectId)).not.toThrow();
        }
      }
    }
  });

  it('resolves abilities through the registry and rejects unknown ids', () => {
    expect(registry.ability('monkey', 'banana-throw').damage).toBe(20);
    expect(() => registry.character('nobody')).toThrow(/nobody/);
  });
});
