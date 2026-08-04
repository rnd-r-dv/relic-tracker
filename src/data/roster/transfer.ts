import { validateRoster, type RosterData } from '../../domain/roster';

export const ROSTER_FORMAT_VERSION = 1;

interface RosterFile {
  formatVersion: number;
  exportedAt: string;
  characters: RosterData['characters'];
  effects: RosterData['effects'];
}

export function serializeRoster(roster: RosterData, now: Date = new Date()): string {
  const file: RosterFile = {
    formatVersion: ROSTER_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    characters: roster.characters,
    effects: roster.effects,
  };
  return JSON.stringify(file, null, 2);
}

export function rosterFilename(now: Date = new Date()): string {
  return `relicfighter-roster-${now.toISOString().slice(0, 10)}.json`;
}

export type ParseResult =
  | { ok: true; roster: RosterData }
  | { ok: false; error: string };

/**
 * Never throws. A bad file is the user handing us the wrong thing, which is a
 * message to show — not an exception to handle at three call sites.
 */
export function parseRosterFile(text: string): ParseResult {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }

  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: 'That file does not look like a roster export.' };
  }
  const file = payload as Partial<RosterFile>;

  if (typeof file.formatVersion === 'number' && file.formatVersion > ROSTER_FORMAT_VERSION) {
    return {
      ok: false,
      error: 'That file was made by a newer version of the app. Update Relicfighter and try again.',
    };
  }
  // A non-numeric formatVersion (or NaN from a hand-edited file) is not a
  // version we can reason about — treat it as not a roster export rather than
  // guessing, so a future format can never be silently misread.
  if (file.formatVersion !== undefined && typeof file.formatVersion !== 'number') {
    return { ok: false, error: 'That file does not look like a roster export.' };
  }
  if (!Array.isArray(file.characters) || !Array.isArray(file.effects)) {
    return { ok: false, error: 'That file does not look like a roster export.' };
  }

  const roster: RosterData = { characters: file.characters, effects: file.effects };
  const errors = validateRoster(roster);
  if (errors.length > 0) return { ok: false, error: errors[0]! };

  return { ok: true, roster };
}
