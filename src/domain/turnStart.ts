import type { BattleState } from './types';
import type { Registry } from './registry';
import { removeDebuffs, stacksOf } from './effects';

export const DISEASE_MAX_HP_PCT_PER_STACK = 0.05;
export const PURIFY_DEBUFFS_PER_STACK = 2;

export type TurnStartStep =
  | { kind: 'decay'; combatantId: string; effectId: string; casterId: string | null; by: number; label: string }
  | { kind: 'cooldown'; combatantId: string; abilityId: string; by: number; label: string }
  | { kind: 'damage'; combatantId: string; amount: number; label: string }
  | { kind: 'removeDebuffs'; combatantId: string; count: number; label: string };

/**
 * Builds the editable list of things that should happen as this combatant's turn
 * begins. Designer ruling: Purify resolves first, then stack decay, then Disease.
 * Purify reads pre-decay stacks; the debuffs it strips never decay or tick.
 */
export function proposeTurnStart(
  state: BattleState, combatantId: string, registry: Registry,
): TurnStartStep[] {
  const c = state.combatants.find((x) => x.id === combatantId);
  if (!c || !c.alive) return [];

  const steps: TurnStartStep[] = [];

  // Purify first, on pre-decay stacks.
  const purify = stacksOf(c, 'purify');
  let survivors = c.effects;
  if (purify > 0) {
    const count = purify * PURIFY_DEBUFFS_PER_STACK;
    steps.push({
      kind: 'removeDebuffs', combatantId: c.id, count,
      label: `Purify ×${purify} → removes ${count} debuffs`,
    });
    survivors = removeDebuffs(c, count, registry).effects;
  }

  const afterDecay = new Map<string, number>();

  for (const active of survivors) {
    const def = registry.effect(active.effectId);
    const remaining = def.decaysOnTurnStart ? active.stacks - 1 : active.stacks;
    afterDecay.set(active.effectId, (afterDecay.get(active.effectId) ?? 0) + Math.max(0, remaining));
    if (!def.decaysOnTurnStart) continue;
    steps.push({
      kind: 'decay',
      combatantId: c.id,
      effectId: active.effectId,
      casterId: active.casterId,
      by: 1,
      label: `${def.name} ×${active.stacks} → ${remaining > 0 ? `×${remaining}` : 'removed'}`,
    });
  }

  for (const [abilityId, turns] of Object.entries(c.cooldowns)) {
    if (turns <= 0) continue;
    const ability = registry.ability(c.characterId, abilityId);
    steps.push({
      kind: 'cooldown',
      combatantId: c.id,
      abilityId,
      by: 1,
      label: `${ability.name} ${turns - 1 > 0 ? `ready in ${turns - 1}` : 'ready'}`,
    });
  }

  const disease = afterDecay.get('disease') ?? 0;
  if (disease > 0) {
    const amount = Math.round(c.maxHp * DISEASE_MAX_HP_PCT_PER_STACK) * disease;
    steps.push({
      kind: 'damage', combatantId: c.id, amount,
      label: `Disease ×${disease} → ${amount} damage`,
    });
  }

  return steps;
}
