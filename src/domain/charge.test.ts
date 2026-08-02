import { describe, it, expect } from 'vitest';
import { CHARGE_RULES, chargeForDamage, addCharge, resetCharge, isUltReady } from './charge';
import type { Combatant } from './types';

const unit = (ultCharge: number): Combatant => ({
  id: 'p1', characterId: 'monkey', team: 'player', slot: 1,
  hp: 120, maxHp: 120, ultCharge, ultMax: 100,
  effects: [], cooldowns: {}, alive: true, passiveFlags: {},
});

describe('charge rules', () => {
  it('uses the documented gains', () => {
    expect(CHARGE_RULES).toEqual({
      ability: 15, m1Hit: 10, perTenDamage: 2, heal: 10, revive: 25,
    });
  });

  it('gives 2 charge per full 10 damage', () => {
    expect(chargeForDamage(0)).toBe(0);
    expect(chargeForDamage(9)).toBe(0);
    expect(chargeForDamage(10)).toBe(2);
    expect(chargeForDamage(35)).toBe(6);
    expect(chargeForDamage(100)).toBe(20);
  });
});

describe('addCharge', () => {
  it('accumulates', () => {
    expect(addCharge(unit(25), CHARGE_RULES.ability).ultCharge).toBe(40);
  });

  it('clamps at the maximum', () => {
    expect(addCharge(unit(95), 20).ultCharge).toBe(100);
  });

  it('never drops below zero', () => {
    expect(addCharge(unit(5), -20).ultCharge).toBe(0);
  });
});

describe('ult readiness', () => {
  it('is ready only at full charge', () => {
    expect(isUltReady(unit(99))).toBe(false);
    expect(isUltReady(unit(100))).toBe(true);
  });

  it('resets to zero after use', () => {
    expect(resetCharge(unit(100)).ultCharge).toBe(0);
  });
});
