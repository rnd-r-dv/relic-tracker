import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from 'react';
import { createRegistry, type Registry } from '../../domain/registry';
import {
  effectUsage, slugify, validateRoster, type RosterData,
} from '../../domain/roster';
import type { CharacterDef, EffectDef } from '../../domain/types';
import { loadRoster, saveRoster } from '../../data/roster/store';
import { useBattle } from './BattleProvider';

const EMPTY: RosterData = { characters: [], effects: [] };

// A function declaration, not a generic arrow: `const f = <T extends ...>` is
// parsed as JSX in a .tsx file and will not compile.
function upsert<T extends { id: string }>(list: T[], next: T): T[] {
  return list.some((item) => item.id === next.id)
    ? list.map((item) => (item.id === next.id ? next : item))
    : [...list, next];
}

interface RosterContextValue {
  roster: RosterData;
  registry: Registry;
  loading: boolean;
  saveCharacter(next: CharacterDef): Promise<string[]>;
  deleteCharacter(id: string): Promise<string[]>;
  saveEffect(next: EffectDef): Promise<string[]>;
  deleteEffect(id: string): Promise<string[]>;
  replaceRoster(next: RosterData): Promise<string[]>;
  newCharacterId(name: string): string;
  newEffectId(name: string): string;
}

const RosterContext = createContext<RosterContextValue | null>(null);

export function useRoster(): RosterContextValue {
  const value = useContext(RosterContext);
  if (!value) throw new Error('useRoster must be used inside a RosterProvider');
  return value;
}

export function RosterProvider({ children }: { children: ReactNode }) {
  const { reportStorageError } = useBattle();
  const [roster, setRoster] = useState<RosterData>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadRoster()
      .then(setRoster)
      .catch(reportStorageError)
      .finally(() => setLoading(false));
  }, [reportStorageError]);

  const registry = useMemo(
    () => createRegistry(roster.characters, roster.effects),
    [roster],
  );

  /**
   * The single write path. Every mutation builds the roster it wants, and
   * this validates the *whole* result before anything is persisted — so a
   * change can never be judged in isolation and leave the roster as a whole
   * inconsistent (deleting an effect an ability still applies, say).
   */
  const commit = useCallback(async (next: RosterData): Promise<string[]> => {
    const errors = validateRoster(next);
    if (errors.length > 0) return errors;
    try {
      await saveRoster(next);
      setRoster(next);
      return [];
    } catch (error) {
      reportStorageError(error);
      return ['Could not save to this device. Your change was not kept.'];
    }
  }, [reportStorageError]);

  const value: RosterContextValue = {
    roster,
    registry,
    loading,

    saveCharacter: (next) => commit({ ...roster, characters: upsert(roster.characters, next) }),

    deleteCharacter: (id) =>
      commit({ ...roster, characters: roster.characters.filter((c) => c.id !== id) }),

    saveEffect: (next) => commit({ ...roster, effects: upsert(roster.effects, next) }),

    deleteEffect: async (id) => {
      // Checked before the commit so the message can name what is using it.
      // validateRoster would also reject this, but only with a message about
      // an unknown effect id — useless to someone trying to tidy up.
      const used = effectUsage(roster, id);
      if (used.length > 0) {
        const where = used.map((u) => `${u.characterName} / ${u.abilityName}`).join(', ');
        return [`That effect is still applied by ${where}. Remove it there first.`];
      }
      return commit({ ...roster, effects: roster.effects.filter((e) => e.id !== id) });
    },

    replaceRoster: (next) => commit(next),

    newCharacterId: (name) => slugify(name, roster.characters.map((c) => c.id)),
    newEffectId: (name) => slugify(name, roster.effects.map((e) => e.id)),
  };

  return <RosterContext.Provider value={value}>{children}</RosterContext.Provider>;
}
