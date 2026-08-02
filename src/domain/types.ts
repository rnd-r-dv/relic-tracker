export type EffectKind = 'buff' | 'debuff';

export interface EffectDef {
  id: string;
  name: string;
  kind: EffectKind;
  /** Human text for one stack, shown in the UI. */
  perStackText: string;
  maxStacks: number | null;
  dispellable: boolean;
  decaysOnTurnStart: boolean;
  /** Tracked per applying combatant (Marked, Frenzy, Resonance). */
  casterScoped: boolean;
  removedWhenCasterDies: boolean;
}

export type EffectTarget = 'self' | 'target' | 'allEnemies' | 'allAllies';

export interface AppliedEffect {
  effectId: string;
  stacks: number;
  target: EffectTarget;
}

export type AbilityKind = 'm1' | 'ability' | 'ult';

export interface AbilityDef {
  id: string;
  name: string;
  kind: AbilityKind;
  damage: number | null;
  /** Turns until reusable. Always 0 for m1 and ult. */
  cooldown: number;
  description: string;
  unblockablePct: number;
  undodgablePct: number;
  appliesEffects: AppliedEffect[];
}

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  maxHp: number;
  ultMax: number;
  ultStart: number;
  accentColor: string;
  abilities: AbilityDef[];
  passiveText: string;
  deploymentText: string | null;
}

export type TeamId = 'player' | 'enemy';

export interface ActiveEffect {
  effectId: string;
  stacks: number;
  /** Combatant id for caster-scoped effects, otherwise null. */
  casterId: string | null;
}

export interface Combatant {
  id: string;
  characterId: string;
  team: TeamId;
  /** 1-based within its own team. */
  slot: number;
  hp: number;
  maxHp: number;
  ultCharge: number;
  ultMax: number;
  effects: ActiveEffect[];
  /** abilityId -> turns remaining. Absent means ready. */
  cooldowns: Record<string, number>;
  alive: boolean;
  /** Once-per-battle passives, e.g. { ancientRebirth: true }. */
  passiveFlags: Record<string, boolean>;
}

export interface BattleState {
  id: string;
  name: string;
  combatants: Combatant[];
  activeId: string;
  round: number;
  createdAt: number;
  updatedAt: number;
}
