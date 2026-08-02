import type { Combatant } from './types';

export const CHARGE_RULES = {
  ability: 15,
  m1Hit: 10,
  perTenDamage: 2,
  heal: 10,
  revive: 25,
} as const;

export function chargeForDamage(amount: number): number {
  return Math.floor(Math.max(0, amount) / 10) * CHARGE_RULES.perTenDamage;
}

export function addCharge(c: Combatant, amount: number): Combatant {
  const ultCharge = Math.max(0, Math.min(c.ultMax, c.ultCharge + amount));
  return { ...c, ultCharge };
}

export function resetCharge(c: Combatant): Combatant {
  return { ...c, ultCharge: 0 };
}

export function isUltReady(c: Combatant): boolean {
  return c.ultCharge >= c.ultMax;
}
