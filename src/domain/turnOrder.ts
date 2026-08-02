import type { Combatant, TeamId } from './types';

const TEAM_ORDER: TeamId[] = ['player', 'enemy'];

/** Slot-interleaved order across both teams: player 1, enemy 1, player 2, enemy 2, … */
export function turnSequence(combatants: Combatant[]): string[] {
  const maxSlot = combatants.reduce((max, c) => Math.max(max, c.slot), 0);
  const sequence: string[] = [];
  for (let slot = 1; slot <= maxSlot; slot++) {
    for (const team of TEAM_ORDER) {
      const found = combatants.find((c) => c.team === team && c.slot === slot);
      if (found) sequence.push(found.id);
    }
  }
  return sequence;
}

export function nextTurn(
  combatants: Combatant[],
  currentId: string,
): { id: string | null; wrapped: boolean } {
  const sequence = turnSequence(combatants);
  const alive = new Map(combatants.map((c) => [c.id, c.alive]));
  if (!sequence.some((id) => alive.get(id))) return { id: null, wrapped: false };

  const start = sequence.indexOf(currentId);
  for (let step = 1; step <= sequence.length; step++) {
    const index = (start + step) % sequence.length;
    const id = sequence[index];
    if (alive.get(id)) return { id, wrapped: index <= start };
  }
  return { id: null, wrapped: false };
}
