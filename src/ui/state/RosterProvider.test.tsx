import { beforeEach, describe, expect, test } from 'vitest';
import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { BattleProvider } from './BattleProvider';
import { RosterProvider, useRoster } from './RosterProvider';
import { DB_NAME } from '../../data/db';

const wrapper = ({ children }: { children: ReactNode }) => (
  <BattleProvider><RosterProvider>{children}</RosterProvider></BattleProvider>
);

const mounted = async () => {
  const { result } = renderHook(() => useRoster(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
};

beforeEach(async () => { await deleteDB(DB_NAME); });

describe('RosterProvider', () => {
  test('loads the seeded roster', async () => {
    const result = await mounted();
    expect(result.current.roster.characters.length).toBeGreaterThan(0);
    expect(result.current.registry.character('monkey').name).toBe('Monkey');
  });

  test('saves an edited character and exposes it through the registry', async () => {
    const result = await mounted();
    const monkey = result.current.roster.characters.find((c) => c.id === 'monkey')!;

    let errors: string[] = ['unset'];
    await act(async () => { errors = await result.current.saveCharacter({ ...monkey, maxHp: 150 }); });

    expect(errors).toEqual([]);
    expect(result.current.registry.character('monkey').maxHp).toBe(150);
  });

  test('rejects an invalid edit and changes nothing', async () => {
    const result = await mounted();
    const monkey = result.current.roster.characters.find((c) => c.id === 'monkey')!;

    let errors: string[] = [];
    await act(async () => { errors = await result.current.saveCharacter({ ...monkey, maxHp: 0 }); });

    expect(errors[0]).toContain('max HP');
    expect(result.current.registry.character('monkey').maxHp).toBe(120);
  });

  test('adds a new character under a generated id', async () => {
    const result = await mounted();
    const id = result.current.newCharacterId('Monkey');
    expect(id).toBe('monkey-2');

    await act(async () => {
      await result.current.saveCharacter({
        id, name: 'Monkey', role: 'Copy', maxHp: 10, ultMax: 100, ultStart: 0,
        accentColor: '#ffffff', passiveText: '', deploymentText: null,
        abilities: [{
          id: 'poke', name: 'Poke', kind: 'm1', damage: 1, cooldown: 0,
          description: 'Pokes.', unblockablePct: 0, undodgablePct: 0, appliesEffects: [],
        }],
      });
    });

    expect(result.current.roster.characters.map((c) => c.id)).toContain('monkey-2');
  });

  test('refuses to delete an effect an ability applies', async () => {
    const result = await mounted();
    let errors: string[] = [];
    await act(async () => { errors = await result.current.deleteEffect('slippery'); });

    expect(errors[0]).toContain('Monkey');
    expect(result.current.roster.effects.map((e) => e.id)).toContain('slippery');
  });

  test('deletes an unused effect', async () => {
    const result = await mounted();
    const unused = result.current.roster.effects
      .find((e) => result.current.roster.characters
        .every((c) => c.abilities.every((a) => a.appliesEffects.every((x) => x.effectId !== e.id))))!;

    await act(async () => { await result.current.deleteEffect(unused.id); });
    expect(result.current.roster.effects.map((e) => e.id)).not.toContain(unused.id);
  });

  test('deletes a character without touching anything else', async () => {
    const result = await mounted();
    const before = result.current.roster.characters.length;
    await act(async () => { await result.current.deleteCharacter('monkey'); });
    expect(result.current.roster.characters).toHaveLength(before - 1);
  });

  test('refuses to delete the last character', async () => {
    const result = await mounted();
    const [keep, ...rest] = result.current.roster.characters;
    for (const c of rest) {
      await act(async () => { await result.current.deleteCharacter(c.id); });
    }
    let errors: string[] = [];
    await act(async () => { errors = await result.current.deleteCharacter(keep!.id); });
    expect(errors[0]).toBe('The roster needs at least one character.');
  });

  test('replaces the whole roster on import', async () => {
    const result = await mounted();
    const one = result.current.roster.characters[0]!;

    await act(async () => {
      await result.current.replaceRoster({ characters: [one], effects: result.current.roster.effects });
    });
    expect(result.current.roster.characters).toHaveLength(1);
  });
});
