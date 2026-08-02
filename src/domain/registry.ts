import type { AbilityDef, CharacterDef, EffectDef } from './types';

export interface Registry {
  characters: CharacterDef[];
  effects: EffectDef[];
  character(id: string): CharacterDef;
  effect(id: string): EffectDef;
  ability(characterId: string, abilityId: string): AbilityDef;
}

export function createRegistry(characters: CharacterDef[], effects: EffectDef[]): Registry {
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const effectMap = new Map(effects.map((e) => [e.id, e]));

  const character = (id: string): CharacterDef => {
    const found = charMap.get(id);
    if (!found) throw new Error(`Unknown character: ${id}`);
    return found;
  };

  return {
    characters,
    effects,
    character,
    effect(id) {
      const found = effectMap.get(id);
      if (!found) throw new Error(`Unknown effect: ${id}`);
      return found;
    },
    ability(characterId, abilityId) {
      const found = character(characterId).abilities.find((a) => a.id === abilityId);
      if (!found) throw new Error(`Unknown ability ${abilityId} on ${characterId}`);
      return found;
    },
  };
}
