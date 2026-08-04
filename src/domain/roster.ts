import type { AbilityDef, CharacterDef, EffectDef, EffectTarget } from './types';

/** A complete roster: everything needed to build a Registry. */
export interface RosterData {
  characters: CharacterDef[];
  effects: EffectDef[];
}

export interface EffectUse {
  characterName: string;
  abilityName: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const TARGETS: EffectTarget[] = ['self', 'target', 'allEnemies', 'allAllies'];

const isInt = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const duplicates = (ids: string[]): string[] => {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) dupes.add(id);
    seen.add(id);
  }
  return [...dupes];
};

function checkAbility(
  character: CharacterDef, ability: AbilityDef, effects: Map<string, EffectDef>, errors: string[],
): void {
  const where = `${character.name} / ${ability.name}`;
  if (ability.name.trim() === '') errors.push(`${character.name} has an ability with a blank name.`);

  if (ability.kind === 'm1' && ability.cooldown !== 0) {
    errors.push(`${where}: a basic attack cannot have a cooldown.`);
  } else if (ability.kind === 'ult' && ability.cooldown !== 0) {
    errors.push(`${where}: an ultimate cannot have a cooldown.`);
  } else if (!isInt(ability.cooldown, 0)) {
    errors.push(`${where}: cooldown must be a whole number of 0 or more.`);
  }

  if (ability.damage !== null && !isInt(ability.damage, 0)) {
    errors.push(`${where}: damage must be a whole number of 0 or more, or blank.`);
  }
  if (!isInt(ability.unblockablePct, 0, 100)) {
    errors.push(`${where}: unblockable must be a whole number between 0 and 100.`);
  }
  if (!isInt(ability.undodgablePct, 0, 100)) {
    errors.push(`${where}: undodgable must be a whole number between 0 and 100.`);
  }

  for (const applied of ability.appliesEffects) {
    const def = effects.get(applied.effectId);
    if (!def) {
      errors.push(`${where} applies unknown effect "${applied.effectId}".`);
      continue;
    }
    if (!isInt(applied.stacks, 1)) errors.push(`${where}: ${def.name} must apply at least 1 stack.`);
    if (!TARGETS.includes(applied.target)) {
      errors.push(`${where}: ${def.name} has an unknown target "${applied.target}".`);
    }
  }
}

function checkCharacter(c: CharacterDef, effects: Map<string, EffectDef>, errors: string[]): void {
  if (c.name.trim() === '') {
    errors.push('A character has a blank name.');
    return;
  }
  if (!isInt(c.maxHp, 1)) errors.push(`${c.name}: max HP must be a whole number of at least 1.`);
  if (!isInt(c.ultMax, 1)) {
    errors.push(`${c.name}: ultimate cost must be a whole number of at least 1.`);
  } else if (!isInt(c.ultStart, 0, c.ultMax)) {
    errors.push(`${c.name}: starting charge must be between 0 and ${c.ultMax}.`);
  }
  if (!HEX.test(c.accentColor)) errors.push(`${c.name}: colour must look like #aabbcc.`);

  if (c.abilities.length === 0) {
    errors.push(`${c.name} needs at least one ability.`);
    return;
  }
  for (const id of duplicates(c.abilities.map((a) => a.id))) {
    errors.push(`${c.name} has two abilities with the id "${id}".`);
  }
  // More than one of either makes the charge rules ambiguous in
  // src/domain/reducer.ts:116, where 'ult' resets charge and 'm1' grants a
  // different amount than a normal ability.
  if (c.abilities.filter((a) => a.kind === 'm1').length > 1) {
    errors.push(`${c.name} has more than one basic attack.`);
  }
  if (c.abilities.filter((a) => a.kind === 'ult').length > 1) {
    errors.push(`${c.name} has more than one ultimate.`);
  }
  for (const ability of c.abilities) checkAbility(c, ability, effects, errors);
}

/**
 * Every problem with a roster, in human-readable form. Empty means valid.
 *
 * Collects all errors rather than stopping at the first: an author fixing one
 * number at a time, with a full save-and-revalidate cycle between each, is a
 * miserable way to correct a card that has three things wrong with it.
 */
export function validateRoster(roster: RosterData): string[] {
  const errors: string[] = [];

  if (roster.characters.length === 0) errors.push('The roster needs at least one character.');
  for (const id of duplicates(roster.characters.map((c) => c.id))) {
    errors.push(`Two characters share the id "${id}".`);
  }
  for (const id of duplicates(roster.effects.map((e) => e.id))) {
    errors.push(`Two effects share the id "${id}".`);
  }

  for (const e of roster.effects) {
    if (e.name.trim() === '') errors.push('An effect has a blank name.');
    if (e.maxStacks !== null && !isInt(e.maxStacks, 1)) {
      errors.push(`${e.name}: max stacks must be blank or a whole number of at least 1.`);
    }
  }

  const effects = new Map(roster.effects.map((e) => [e.id, e]));
  for (const c of roster.characters) checkCharacter(c, effects, errors);

  return errors;
}

/** Which abilities apply this effect. Empty means the effect is safe to delete. */
export function effectUsage(roster: RosterData, effectId: string): EffectUse[] {
  return roster.characters.flatMap((c) =>
    c.abilities
      .filter((a) => a.appliesEffects.some((e) => e.effectId === effectId))
      .map((a) => ({ characterName: c.name, abilityName: a.name })));
}

/**
 * A stable id derived from a name, unique against `taken`.
 *
 * Called once at creation. Ids are immutable afterwards, so a later rename
 * never invalidates an ability's effect reference or a battle's snapshot.
 */
export function slugify(name: string, taken: Iterable<string>): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'unnamed';

  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
