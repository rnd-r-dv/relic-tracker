import { ROSTER, db } from '../db';
import { validateRoster, type RosterData } from '../../domain/roster';
import { BUILTIN_CHARACTERS } from '../builtins/characters';
import { BUILTIN_EFFECTS } from '../builtins/effects';

const KEY = 'current';

/**
 * The whole roster is one record. It is small and always read and written
 * whole, and a single record makes every write atomic — an import can never
 * land half-applied.
 */
export async function loadRoster(): Promise<RosterData> {
  const stored = await (await db()).get(ROSTER, KEY);
  if (stored) return stored as RosterData;

  const seed: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };
  await (await db()).put(ROSTER, seed, KEY);
  return seed;
}

export async function saveRoster(roster: RosterData): Promise<void> {
  const errors = validateRoster(roster);
  if (errors.length > 0) throw new Error(errors[0]);
  await (await db()).put(ROSTER, roster, KEY);
}
