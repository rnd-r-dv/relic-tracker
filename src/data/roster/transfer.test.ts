import { describe, expect, test } from 'vitest';
import { parseRosterFile, rosterFilename, serializeRoster } from './transfer';
import { BUILTIN_CHARACTERS } from '../builtins/characters';
import { BUILTIN_EFFECTS } from '../builtins/effects';
import type { RosterData } from '../../domain/roster';

const roster: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };

describe('transfer', () => {
  test('round-trips a roster exactly', () => {
    const parsed = parseRosterFile(serializeRoster(roster));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.roster).toEqual(roster);
  });

  test('names the file after the date', () => {
    expect(rosterFilename(new Date('2026-08-04T22:15:00Z'))).toBe('relicfighter-roster-2026-08-04.json');
  });

  test('records the format version and export time', () => {
    const payload = JSON.parse(serializeRoster(roster, new Date('2026-08-04T22:15:00Z')));
    expect(payload.formatVersion).toBe(1);
    expect(payload.exportedAt).toBe('2026-08-04T22:15:00.000Z');
  });

  test('rejects malformed JSON without throwing', () => {
    const parsed = parseRosterFile('{ not json');
    expect(parsed).toEqual({ ok: false, error: 'That file is not valid JSON.' });
  });

  test('rejects a newer format version', () => {
    const text = JSON.stringify({ formatVersion: 2, characters: [], effects: [] });
    expect(parseRosterFile(text)).toEqual({
      ok: false,
      error: 'That file was made by a newer version of the app. Update Relicfighter and try again.',
    });
  });

  test('rejects a non-numeric format version rather than guessing', () => {
    const text = JSON.stringify({ formatVersion: '1', characters: [], effects: [] });
    expect(parseRosterFile(text)).toEqual({
      ok: false, error: 'That file does not look like a roster export.',
    });
  });

  test('rejects a file that is not a roster at all', () => {
    expect(parseRosterFile('{"hello":"world"}')).toEqual({
      ok: false, error: 'That file does not look like a roster export.',
    });
  });

  test('rejects a structurally valid file whose content breaks the rules', () => {
    const broken = JSON.parse(serializeRoster(roster));
    broken.characters[0].abilities[0].appliesEffects = [
      { effectId: 'nonexistent', stacks: 1, target: 'target' },
    ];
    const parsed = parseRosterFile(JSON.stringify(broken));
    expect(parsed.ok).toBe(false);
    expect(parsed.ok === false && parsed.error).toContain('applies unknown effect "nonexistent"');
  });
});
