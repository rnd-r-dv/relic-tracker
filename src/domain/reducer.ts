import type { BattleState, Combatant } from './types';
import type { Registry } from './registry';
import type { TurnStartStep } from './turnStart';
import { nextTurn } from './turnOrder';
import { CHARGE_RULES, addCharge, chargeForDamage, resetCharge } from './charge';
import {
  addEffect, decayEffect, dropEffectsFromDeadCaster,
  removeDebuffs, removeEffect, setEffectStacks,
} from './effects';

export type BattleAction =
  | { type: 'damage'; combatantId: string; amount: number; sourceId?: string | null }
  | { type: 'heal'; combatantId: string; amount: number; healerId?: string | null }
  | { type: 'setHp'; combatantId: string; hp: number }
  | { type: 'addEffect'; combatantId: string; effectId: string; stacks: number; casterId: string | null }
  | { type: 'setEffectStacks'; combatantId: string; effectId: string; casterId: string | null; stacks: number }
  | { type: 'removeEffect'; combatantId: string; effectId: string; casterId: string | null }
  | { type: 'addCharge'; combatantId: string; amount: number }
  | { type: 'setCharge'; combatantId: string; charge: number }
  | { type: 'useAbility'; combatantId: string; abilityId: string }
  | { type: 'setAlive'; combatantId: string; alive: boolean; hp?: number }
  | { type: 'setPassiveFlag'; combatantId: string; flag: string; value: boolean }
  | { type: 'endTurn'; steps: TurnStartStep[] };

const mapUnit = (s: BattleState, id: string, fn: (c: Combatant) => Combatant): BattleState => ({
  ...s,
  combatants: s.combatants.map((c) => (c.id === id ? fn(c) : c)),
});

const mapAll = (s: BattleState, fn: (c: Combatant) => Combatant): BattleState => ({
  ...s,
  combatants: s.combatants.map(fn),
});

/** Applies death consequences: caster-scoped effects owned by the dead unit fall off everyone. */
const settleDeath = (s: BattleState, deadId: string, registry: Registry): BattleState =>
  mapAll(s, (c) => dropEffectsFromDeadCaster(c, deadId, registry));

function applyDamage(s: BattleState, id: string, amount: number, sourceId: string | null | undefined, registry: Registry): BattleState {
  const target = s.combatants.find((c) => c.id === id);
  if (!target || !target.alive || amount <= 0) return s;

  const hp = Math.max(0, target.hp - amount);
  const died = hp === 0;
  // Charge scales with damage actually dealt — overkill past 0 HP grants nothing.
  const dealt = chargeForDamage(target.hp - hp);
  let next = mapUnit(s, id, (c) => addCharge({ ...c, hp, alive: !died }, dealt));
  // `sourceId !== id` guards self-inflicted damage: the target was already
  // granted `dealt` on the line above, and granting it again as the source
  // would silently pay out double.
  if (sourceId && sourceId !== id) next = mapUnit(next, sourceId, (c) => addCharge(c, dealt));
  return died ? settleDeath(next, id, registry) : next;
}

function applyStep(s: BattleState, step: TurnStartStep, registry: Registry): BattleState {
  switch (step.kind) {
    case 'decay':
      return mapUnit(s, step.combatantId, (c) => decayEffect(c, step.effectId, step.casterId, step.by));
    case 'cooldown':
      return mapUnit(s, step.combatantId, (c) => ({
        ...c,
        cooldowns: { ...c.cooldowns, [step.abilityId]: Math.max(0, (c.cooldowns[step.abilityId] ?? 0) - step.by) },
      }));
    case 'damage':
      return applyDamage(s, step.combatantId, step.amount, null, registry);
    case 'removeDebuffs':
      return mapUnit(s, step.combatantId, (c) => removeDebuffs(c, step.count, registry));
  }
}

export function reduce(state: BattleState, action: BattleAction, registry: Registry): BattleState {
  switch (action.type) {
    case 'damage':
      return applyDamage(state, action.combatantId, action.amount, action.sourceId, registry);

    case 'heal': {
      const target = state.combatants.find((c) => c.id === action.combatantId);
      if (!target || !target.alive || action.amount <= 0) return state;
      let next = mapUnit(state, action.combatantId, (c) => ({ ...c, hp: Math.min(c.maxHp, c.hp + action.amount) }));
      if (action.healerId) next = mapUnit(next, action.healerId, (c) => addCharge(c, CHARGE_RULES.heal));
      return next;
    }

    case 'setHp': {
      const hp = Math.max(0, action.hp);
      const next = mapUnit(state, action.combatantId, (c) => ({
        ...c, hp: Math.min(c.maxHp, hp), alive: hp > 0 ? c.alive : false,
      }));
      return hp === 0 ? settleDeath(next, action.combatantId, registry) : next;
    }

    case 'addEffect':
      return mapUnit(state, action.combatantId, (c) =>
        addEffect(c, action.effectId, action.stacks, action.casterId, registry));

    case 'setEffectStacks':
      return mapUnit(state, action.combatantId, (c) =>
        setEffectStacks(c, action.effectId, action.casterId, action.stacks, registry));

    case 'removeEffect':
      return mapUnit(state, action.combatantId, (c) =>
        removeEffect(c, action.effectId, action.casterId));

    case 'addCharge':
      return mapUnit(state, action.combatantId, (c) => addCharge(c, action.amount));

    case 'setCharge':
      return mapUnit(state, action.combatantId, (c) =>
        addCharge({ ...c, ultCharge: 0 }, action.charge));

    case 'useAbility': {
      const actor = state.combatants.find((c) => c.id === action.combatantId);
      if (!actor) return state;
      const ability = registry.ability(actor.characterId, action.abilityId);
      return mapUnit(state, action.combatantId, (c) => {
        if (ability.kind === 'ult') return resetCharge(c);
        const charged = addCharge(c, ability.kind === 'm1' ? CHARGE_RULES.m1Hit : CHARGE_RULES.ability);
        if (ability.cooldown <= 0) return charged;
        return { ...charged, cooldowns: { ...charged.cooldowns, [ability.id]: ability.cooldown } };
      });
    }

    case 'setAlive': {
      const next = mapUnit(state, action.combatantId, (c) => ({
        ...c,
        alive: action.alive,
        hp: action.alive ? Math.min(c.maxHp, action.hp ?? Math.max(1, c.hp)) : 0,
      }));
      return action.alive ? next : settleDeath(next, action.combatantId, registry);
    }

    case 'setPassiveFlag':
      return mapUnit(state, action.combatantId, (c) => ({
        ...c, passiveFlags: { ...c.passiveFlags, [action.flag]: action.value },
      }));

    case 'endTurn': {
      const applied = action.steps.reduce((s, step) => applyStep(s, step, registry), state);
      const { id, wrapped } = nextTurn(applied.combatants, applied.activeId);
      return {
        ...applied,
        activeId: id ?? applied.activeId,
        round: wrapped ? applied.round + 1 : applied.round,
      };
    }
  }
}
