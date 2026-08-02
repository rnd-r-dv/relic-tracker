import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { BattleScreen } from './BattleScreen';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

function AutoStart() {
  const { state, startBattle } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'tek-sniper', team: 'player', slot: 2 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
    ]);
    return null;
  }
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
      // control's accessible name, so an unscoped query is ambiguous.
      const plate = screen.getByRole('group', { name: new RegExp(name) });
      expect(within(plate).getAllByRole('button').length).toBeGreaterThan(0);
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
});
