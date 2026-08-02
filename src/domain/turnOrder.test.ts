import { describe, it, expect } from 'vitest';
import { turnSequence, nextTurn } from './turnOrder';
import type { Combatant, TeamId } from './types';

const unit = (id: string, team: TeamId, slot: number, alive = true): Combatant => ({
  id, characterId: 'x', team, slot, hp: alive ? 10 : 0, maxHp: 10,
  ultCharge: 0, ultMax: 100, effects: [], cooldowns: {}, alive, passiveFlags: {},
});

const twoVsTwo = [
  unit('p1', 'player', 1), unit('p2', 'player', 2),
  unit('e1', 'enemy', 1), unit('e2', 'enemy', 2),
];

describe('turnSequence', () => {
  it('interleaves slots across teams — the documented 1, 3, 2, 4', () => {
    expect(turnSequence(twoVsTwo)).toEqual(['p1', 'e1', 'p2', 'e2']);
  });

  it('handles 1v1', () => {
    expect(turnSequence([unit('p1', 'player', 1), unit('e1', 'enemy', 1)]))
      .toEqual(['p1', 'e1']);
  });

  it('handles 3v3', () => {
    const six = [1, 2, 3].flatMap((s) => [unit(`p${s}`, 'player', s), unit(`e${s}`, 'enemy', s)]);
    expect(turnSequence(six)).toEqual(['p1', 'e1', 'p2', 'e2', 'p3', 'e3']);
  });

  it('skips missing slots on uneven teams', () => {
    const uneven = [
      unit('p1', 'player', 1), unit('p2', 'player', 2),
      unit('e1', 'enemy', 1), unit('e2', 'enemy', 2), unit('e3', 'enemy', 3),
    ];
    expect(turnSequence(uneven)).toEqual(['p1', 'e1', 'p2', 'e2', 'e3']);
  });
});

describe('nextTurn', () => {
  it('advances to the next combatant without wrapping', () => {
    expect(nextTurn(twoVsTwo, 'p1')).toEqual({ id: 'e1', wrapped: false });
  });

  it('wraps to the start and reports a new round', () => {
    expect(nextTurn(twoVsTwo, 'e2')).toEqual({ id: 'p1', wrapped: true });
  });

  it('skips defeated combatants', () => {
    const withDead = [
      unit('p1', 'player', 1), unit('p2', 'player', 2),
      unit('e1', 'enemy', 1, false), unit('e2', 'enemy', 2),
    ];
    expect(nextTurn(withDead, 'p1')).toEqual({ id: 'p2', wrapped: false });
  });

  it('wraps past trailing dead combatants', () => {
    const withDead = [
      unit('p1', 'player', 1), unit('p2', 'player', 2, false),
      unit('e1', 'enemy', 1), unit('e2', 'enemy', 2, false),
    ];
    expect(nextTurn(withDead, 'e1')).toEqual({ id: 'p1', wrapped: true });
  });

  it('returns null when everyone is defeated', () => {
    const allDead = twoVsTwo.map((c) => ({ ...c, alive: false }));
    expect(nextTurn(allDead, 'p1')).toEqual({ id: null, wrapped: false });
  });

  it('finds the next living combatant even if the current one has died', () => {
    const withDead = [
      unit('p1', 'player', 1, false), unit('p2', 'player', 2),
      unit('e1', 'enemy', 1), unit('e2', 'enemy', 2),
    ];
    expect(nextTurn(withDead, 'p1')).toEqual({ id: 'e1', wrapped: false });
  });
});
