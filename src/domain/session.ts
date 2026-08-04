import type { BattleState } from './types';
import type { RosterData } from './roster';
import { createRegistry, type Registry } from './registry';
import { reduce, type BattleAction } from './reducer';

export interface BattleSession {
  initial: BattleState;
  actions: BattleAction[];
  undone: BattleAction[];
  /**
   * The definitions this battle started with. Replay uses these and never the
   * live roster, so editing or deleting a character can neither rewrite this
   * battle's history nor make it fail to load.
   */
  roster: RosterData;
}

export interface LogEntry {
  index: number;
  round: number;
  text: string;
}

export function createSession(initial: BattleState, roster: RosterData): BattleSession {
  return { initial, actions: [], undone: [], roster };
}

const registryFor = (session: BattleSession): Registry =>
  createRegistry(session.roster.characters, session.roster.effects);

export function apply(session: BattleSession, action: BattleAction): BattleSession {
  return { ...session, actions: [...session.actions, action], undone: [] };
}

export const canUndo = (s: BattleSession): boolean => s.actions.length > 0;
export const canRedo = (s: BattleSession): boolean => s.undone.length > 0;

export function undo(session: BattleSession): BattleSession {
  if (!canUndo(session)) return session;
  const actions = session.actions.slice(0, -1);
  const last = session.actions[session.actions.length - 1];
  return { ...session, actions, undone: [...session.undone, last] };
}

export function redo(session: BattleSession): BattleSession {
  if (!canRedo(session)) return session;
  const undone = session.undone.slice(0, -1);
  const next = session.undone[session.undone.length - 1];
  return { ...session, actions: [...session.actions, next], undone };
}

export function replay(session: BattleSession): { state: BattleState; log: LogEntry[] } {
  const registry = registryFor(session);
  const log: LogEntry[] = [];
  let state = session.initial;
  session.actions.forEach((action, index) => {
    log.push({ index, round: state.round, text: describeAction(action, state, registry) });
    state = reduce(state, action, registry);
  });
  return { state, log };
}

export function currentState(session: BattleSession): BattleState {
  return replay(session).state;
}

const nameOf = (state: BattleState, id: string | null | undefined, registry: Registry): string => {
  const combatant = state.combatants.find((c) => c.id === id);
  return combatant ? registry.character(combatant.characterId).name : 'Someone';
};

export function describeAction(action: BattleAction, state: BattleState, registry: Registry): string {
  const who = (id: string | null | undefined) => nameOf(state, id, registry);

  switch (action.type) {
    case 'damage':
      return action.sourceId
        ? `${who(action.sourceId)} deals ${action.amount} damage to ${who(action.combatantId)}`
        : `${who(action.combatantId)} takes ${action.amount} damage`;
    case 'heal':
      return action.healerId
        ? `${who(action.healerId)} heals ${who(action.combatantId)} for ${action.amount}`
        : `${who(action.combatantId)} heals ${action.amount}`;
    case 'setHp':
      return `${who(action.combatantId)} HP set to ${action.hp}`;
    case 'addEffect': {
      const def = registry.effect(action.effectId);
      const verb = def.kind === 'debuff' ? 'suffers' : 'gains';
      return `${who(action.combatantId)} ${verb} ${def.name} ×${action.stacks}`;
    }
    case 'setEffectStacks':
      return `${who(action.combatantId)} set to ${registry.effect(action.effectId).name} ×${action.stacks}`;
    case 'removeEffect':
      return `${who(action.combatantId)} loses ${registry.effect(action.effectId).name}`;
    case 'addCharge':
      return `${who(action.combatantId)} gains ${action.amount} charge`;
    case 'setCharge':
      return `${who(action.combatantId)} charge set to ${action.charge}`;
    case 'useAbility': {
      const combatant = state.combatants.find((c) => c.id === action.combatantId);
      const ability = combatant ? registry.ability(combatant.characterId, action.abilityId) : null;
      return `${who(action.combatantId)} uses ${ability?.name ?? action.abilityId}`;
    }
    case 'setAlive':
      return action.alive
        ? `${who(action.combatantId)} is revived at ${action.hp ?? 1} HP`
        : `${who(action.combatantId)} is defeated`;
    case 'setPassiveFlag':
      return `${who(action.combatantId)} passive ${action.flag} ${action.value ? 'used' : 'reset'}`;
    case 'endTurn':
      return `${who(state.activeId)} ends their turn`;
  }
}
