import type { BattleState, Combatant, TeamId } from './types';
import type { Registry } from './registry';
import { turnSequence } from './turnOrder';

export interface CombatantPick {
  characterId: string;
  team: TeamId;
  slot: number;
}

const KAI_SOLO_MODIFIER = 1.1;
const KAI_ALLIED_MODIFIER = 0.9;

export function createBattle(
  opts: { id: string; name: string; picks: CombatantPick[] },
  registry: Registry,
  now: number = Date.now(),
): BattleState {
  for (const team of ['player', 'enemy'] as TeamId[]) {
    const slots = opts.picks.filter((p) => p.team === team).map((p) => p.slot);
    if (slots.length === 0) throw new Error(`Team ${team} has no combatants`);
    if (new Set(slots).size !== slots.length) throw new Error(`Duplicate slot on team ${team}`);
  }

  const combatants: Combatant[] = opts.picks.map((pick) => {
    const def = registry.character(pick.characterId);
    const allies = opts.picks.filter((p) => p.team === pick.team).length;
    const solo = allies === 1;
    const modifier = def.deploymentText === null ? 1 : solo ? KAI_SOLO_MODIFIER : KAI_ALLIED_MODIFIER;
    const maxHp = Math.round(def.maxHp * modifier);
    const passiveFlags: Record<string, boolean> = def.deploymentText === null ? {} : { soloBonus: solo };

    return {
      id: `${pick.team === 'player' ? 'p' : 'e'}${pick.slot}`,
      characterId: def.id,
      team: pick.team,
      slot: pick.slot,
      hp: maxHp,
      maxHp,
      ultCharge: def.ultStart,
      ultMax: def.ultMax,
      effects: [],
      cooldowns: {},
      alive: true,
      passiveFlags,
    };
  });

  return {
    id: opts.id,
    name: opts.name,
    combatants,
    activeId: turnSequence(combatants)[0],
    round: 1,
    createdAt: now,
    updatedAt: now,
  };
}
