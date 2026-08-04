import { describe, expect, test } from 'vitest';
import { effectUsage, slugify, validateRoster, type RosterData } from './roster';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { CharacterDef, EffectDef } from './types';

const effect = (over: Partial<EffectDef> = {}): EffectDef => ({
  id: 'burn', name: 'Burn', kind: 'debuff', perStackText: 'Ouch.',
  maxStacks: null, dispellable: true, decaysOnTurnStart: true,
  casterScoped: false, removedWhenCasterDies: false, ...over,
});

const character = (over: Partial<CharacterDef> = {}): CharacterDef => ({
  id: 'hero', name: 'Hero', role: 'DPS', maxHp: 100, ultMax: 100, ultStart: 0,
  accentColor: '#aabbcc', passiveText: '', deploymentText: null,
  abilities: [
    { id: 'hit', name: 'Hit', kind: 'm1', damage: 10, cooldown: 0, description: 'Hits.',
      unblockablePct: 0, undodgablePct: 0, appliesEffects: [] },
    { id: 'big', name: 'Big', kind: 'ult', damage: 50, cooldown: 0, description: 'Booms.',
      unblockablePct: 0, undodgablePct: 0, appliesEffects: [] },
  ],
  ...over,
});

const roster = (over: Partial<RosterData> = {}): RosterData => ({
  characters: [character()], effects: [effect()], ...over,
});

describe('validateRoster', () => {
  test('accepts a minimal well-formed roster', () => {
    expect(validateRoster(roster())).toEqual([]);
  });

  // This is the regression net for the shipped content: the rules describe
  // the cards that already exist. If a rule ever fails here, the rule is
  // wrong, not the content.
  test('accepts the shipped builtins', () => {
    expect(validateRoster({ characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS })).toEqual([]);
  });

  test('requires at least one character', () => {
    expect(validateRoster(roster({ characters: [] }))).toContain('The roster needs at least one character.');
  });

  test('rejects duplicate character ids', () => {
    const errors = validateRoster(roster({ characters: [character(), character({ name: 'Twin' })] }));
    expect(errors).toContain('Two characters share the id "hero".');
  });

  test('rejects duplicate effect ids', () => {
    const errors = validateRoster(roster({ effects: [effect(), effect({ name: 'Scorch' })] }));
    expect(errors).toContain('Two effects share the id "burn".');
  });

  test('rejects a character with no abilities', () => {
    expect(validateRoster(roster({ characters: [character({ abilities: [] })] })))
      .toContain('Hero needs at least one ability.');
  });

  test('rejects duplicate ability ids within a character', () => {
    const abilities = [...character().abilities, { ...character().abilities[0]!, name: 'Hit Again' }];
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero has two abilities with the id "hit".');
  });

  test('rejects two basic attacks', () => {
    const abilities = [...character().abilities, { ...character().abilities[0]!, id: 'hit2', name: 'Jab' }];
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero has more than one basic attack.');
  });

  test('rejects two ultimates', () => {
    const abilities = [...character().abilities, { ...character().abilities[1]!, id: 'big2', name: 'Boom' }];
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero has more than one ultimate.');
  });

  test('rejects a blank name', () => {
    expect(validateRoster(roster({ characters: [character({ name: '   ' })] })))
      .toContain('A character has a blank name.');
  });

  test('rejects a non-positive maxHp', () => {
    expect(validateRoster(roster({ characters: [character({ maxHp: 0 })] })))
      .toContain('Hero: max HP must be a whole number of at least 1.');
  });

  test('rejects ultStart above ultMax', () => {
    expect(validateRoster(roster({ characters: [character({ ultMax: 100, ultStart: 101 })] })))
      .toContain('Hero: starting charge must be between 0 and 100.');
  });

  test('rejects a malformed accent colour', () => {
    expect(validateRoster(roster({ characters: [character({ accentColor: 'red' })] })))
      .toContain('Hero: colour must look like #aabbcc.');
  });

  test('rejects a cooldown on a basic attack', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'm1' ? { ...a, cooldown: 2 } : a));
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero / Hit: a basic attack cannot have a cooldown.');
  });

  test('rejects a cooldown on an ultimate', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'ult' ? { ...a, cooldown: 3 } : a));
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero / Big: an ultimate cannot have a cooldown.');
  });

  test('rejects negative damage', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'm1' ? { ...a, damage: -1 } : a));
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero / Hit: damage must be a whole number of 0 or more, or blank.');
  });

  test('rejects a percentage above 100', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'm1' ? { ...a, unblockablePct: 101 } : a));
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero / Hit: unblockable must be a whole number between 0 and 100.');
  });

  test('rejects an ability applying an unknown effect', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'm1'
      ? { ...a, appliesEffects: [{ effectId: 'frostbite', stacks: 1, target: 'target' as const }] }
      : a));
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero / Hit applies unknown effect "frostbite".');
  });

  test('rejects zero stacks', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'm1'
      ? { ...a, appliesEffects: [{ effectId: 'burn', stacks: 0, target: 'target' as const }] }
      : a));
    expect(validateRoster(roster({ characters: [character({ abilities })] })))
      .toContain('Hero / Hit: Burn must apply at least 1 stack.');
  });

  test('rejects maxStacks below 1', () => {
    expect(validateRoster(roster({ effects: [effect({ maxStacks: 0 })] })))
      .toContain('Burn: max stacks must be blank or a whole number of at least 1.');
  });

  test('reports every problem at once rather than stopping at the first', () => {
    const errors = validateRoster(roster({ characters: [character({ maxHp: 0, accentColor: 'red' })] }));
    expect(errors).toHaveLength(2);
  });
});

describe('effectUsage', () => {
  test('names every ability applying the effect', () => {
    const abilities = character().abilities.map((a) => (a.kind === 'm1'
      ? { ...a, appliesEffects: [{ effectId: 'burn', stacks: 1, target: 'target' as const }] }
      : a));
    expect(effectUsage(roster({ characters: [character({ abilities })] }), 'burn'))
      .toEqual([{ characterName: 'Hero', abilityName: 'Hit' }]);
  });

  test('is empty for an unused effect', () => {
    expect(effectUsage(roster(), 'burn')).toEqual([]);
  });
});

describe('slugify', () => {
  test('lowercases and hyphenates', () => {
    expect(slugify('Tek Sniper', [])).toBe('tek-sniper');
  });

  test('strips punctuation and collapses runs', () => {
    expect(slugify("  Kai's  Ember — Dragon!  ", [])).toBe('kai-s-ember-dragon');
  });

  test('suffixes to avoid a taken id', () => {
    expect(slugify('Monkey', ['monkey'])).toBe('monkey-2');
    expect(slugify('Monkey', ['monkey', 'monkey-2'])).toBe('monkey-3');
  });

  test('falls back when the name has no usable characters', () => {
    expect(slugify('!!!', [])).toBe('unnamed');
    expect(slugify('!!!', ['unnamed'])).toBe('unnamed-2');
  });
});
