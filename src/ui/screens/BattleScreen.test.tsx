import { useEffect, useRef } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { BattleScreen } from './BattleScreen';
import { DB_NAME } from '../../data/storage';
import { BUILTIN_CHARACTERS } from '../../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';
import type { RosterData } from '../../domain/roster';
import { runBackHandlers, clearBackHandlers } from '../native/backHandlers';

const ROSTER: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };

beforeEach(async () => { await deleteDB(DB_NAME); });

const PICKS = [
  { characterId: 'monkey', team: 'player', slot: 1 },
  { characterId: 'tek-sniper', team: 'player', slot: 2 },
  { characterId: 'void-reaper', team: 'enemy', slot: 1 },
  { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
] as const;

function AutoStart() {
  const { state, startBattle } = useBattle();
  if (!state) {
    startBattle('Skirmish', [...PICKS], ROSTER);
    return null;
  }
  return <BattleScreen />;
}

/** Starts the same battle, then drops one combatant to 0 HP so the defeated-plate path is exercised. */
function AutoStartWithCasualty({ targetId }: { targetId: string }) {
  const { state, startBattle, dispatch } = useBattle();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startBattle('Skirmish', [...PICKS], ROSTER);
  }, [startBattle]);

  useEffect(() => {
    const target = state?.combatants.find((c) => c.id === targetId);
    if (target?.alive) dispatch({ type: 'setHp', combatantId: targetId, hp: 0 });
  }, [state, dispatch, targetId]);

  if (!state) return null;
  return <BattleScreen />;
}

const renderBattle = () => render(<BattleProvider><AutoStart /></BattleProvider>);

describe('BattleScreen', () => {
  it('lists both teams under their headings', () => {
    renderBattle();
    expect(screen.getByText('Adversaries')).toBeInTheDocument();
    expect(screen.getByText('Your band')).toBeInTheDocument();
    for (const name of ['Monkey', 'Tek Sniper', 'Void Reaper', 'Ember Dragon']) {
      // Scoped to each unit's plate (role="group") rather than a bare global
      // button lookup: the up-next combatant's name is also the end-turn
      // control's accessible name, so an unscoped query is ambiguous. Group
      // names are unique and no ability button's name overlaps a character's
      // name, so this still requires a named tap target inside the plate.
      const plate = screen.getByRole('group', { name: new RegExp(name) });
      expect(within(plate).getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
    }
  });

  it('shows the round and whose turn it is', () => {
    renderBattle();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    expect(screen.getByText('Monkey moves')).toBeInTheDocument();
  });

  it('shows an ability bar only for the acting unit', () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    expect(within(monkey).getByRole('button', { name: /Banana Throw/ })).toBeInTheDocument();
    const sniper = screen.getByRole('group', { name: /Tek Sniper/ });
    expect(within(sniper).queryByRole('button', { name: /Photon Shot/ })).toBeNull();
  });

  it('disables the ult until charge is full', () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    expect(within(monkey).getByRole('button', { name: /Banana Minigun/ })).toBeDisabled();
  });

  it('puts an ability on cooldown when used', async () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    await userEvent.click(within(monkey).getByRole('button', { name: /Banana Throw/ }));
    expect(within(monkey).getByRole('button', { name: /Banana Throw.*ready in 2/i })).toBeDisabled();
  });

  it('names the next combatant on the end turn control', () => {
    renderBattle();
    expect(screen.getByRole('button', { name: /End turn.*Void Reaper/ })).toBeInTheDocument();
  });

  it('overgrows a defeated unit with vines', () => {
    render(<BattleProvider><AutoStartWithCasualty targetId="e1" /></BattleProvider>);
    const voidReaper = screen.getByRole('group', { name: /Void Reaper/ });
    expect(voidReaper.className).toContain('plate--dead');
    // Vine is a decorative aria-hidden <svg>, so it carries no accessible
    // role/name to query by; asserting on its class is the only way to
    // confirm the overgrowth ornament rendered for this plate.
    expect(voidReaper.querySelectorAll('svg.vine').length).toBe(2);
  });

  // --- wide-screen layout structure -------------------------------------
  //
  // jsdom doesn't run CSS, so none of this can prove the `@media (min-width:
  // 900px)` grid actually reflows pixels on a real 1024px window — that part
  // stays visual-only. What's genuinely assertable, and what a fixed-position
  // overlay would fail, is that a sheet is wired into the DOM as a sibling of
  // `.screen` under a shared `.battle-layout` container rather than nested
  // inside `.screen` or detached from it — that's the structural precondition
  // the CSS grid (`.battle-layout--panel`) relies on to reserve a real column
  // for the sheet instead of the sheet floating on top of the roster.
  it('wires the detail sheet as a sibling of the overview, not nested inside it', async () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    await userEvent.click(within(monkey).getByRole('button', { name: /Monkey/ }));

    const sheet = screen.getByRole('complementary', { name: 'Monkey detail' });
    const overview = screen.getByText('Adversaries').closest('.screen');
    expect(overview).not.toBeNull();

    expect(sheet.closest('.screen')).toBeNull();
    expect(sheet.parentElement).toBe(overview!.parentElement);
    expect(sheet.parentElement!.className).toContain('battle-layout');
  });

  it('wires the turn-start sheet the same way, as a sibling of the overview', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));

    const sheet = screen.getByRole('dialog', { name: /turn begins/i });
    const overview = screen.getByText('Adversaries').closest('.screen');
    expect(overview).not.toBeNull();

    expect(sheet.closest('.screen')).toBeNull();
    expect(sheet.parentElement).toBe(overview!.parentElement);
    expect(sheet.parentElement!.className).toContain('battle-layout');
  });

  it('only reserves the second grid track while a sheet is actually open', async () => {
    renderBattle();
    const layout = screen.getByText('Adversaries').closest('.battle-layout');
    expect(layout).not.toBeNull();
    expect(layout!.className).not.toContain('battle-layout--panel');

    const monkey = screen.getByRole('group', { name: /Monkey/ });
    await userEvent.click(within(monkey).getByRole('button', { name: /Monkey/ }));
    expect(layout!.className).toContain('battle-layout--panel');
  });
});

describe('back press', () => {
  beforeEach(() => clearBackHandlers());

  it('closes an open detail sheet instead of leaving the screen', async () => {
    const user = userEvent.setup();
    renderBattle();

    await user.click(screen.getAllByRole('button', { name: /Monkey/ })[0]!);
    expect(screen.getByLabelText(/Monkey detail/)).toBeInTheDocument();

    let consumed = false;
    act(() => { consumed = runBackHandlers(); });

    expect(consumed).toBe(true);
    expect(screen.queryByLabelText(/Monkey detail/)).not.toBeInTheDocument();
  });

  it('closes an open turn-start sheet', async () => {
    const user = userEvent.setup();
    renderBattle();

    await user.click(screen.getByRole('button', { name: /End turn/ }));
    expect(screen.getByRole('button', { name: /^Cancel$/ })).toBeInTheDocument();

    let consumed = false;
    act(() => { consumed = runBackHandlers(); });

    expect(consumed).toBe(true);
    expect(screen.queryByRole('button', { name: /^Cancel$/ })).not.toBeInTheDocument();
  });

  it('declines the press when no sheet is open', () => {
    renderBattle();
    expect(runBackHandlers()).toBe(false);
  });
});
