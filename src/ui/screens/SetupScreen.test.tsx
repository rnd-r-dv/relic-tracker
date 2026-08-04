import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider } from '../state/BattleProvider';
import { RosterProvider } from '../state/RosterProvider';
import { SetupScreen } from './SetupScreen';
import { DB_NAME } from '../../data/storage';
import { saveRoster } from '../../data/roster/store';

beforeEach(async () => { await deleteDB(DB_NAME); });

const renderSetup = (onStarted = vi.fn()) => {
  render(
    <BattleProvider><RosterProvider><SetupScreen onStarted={onStarted} /></RosterProvider></BattleProvider>,
  );
  return onStarted;
};

describe('SetupScreen', () => {
  it('defaults to two combatants a side', async () => {
    renderSetup();
    await screen.findAllByRole('option');
    expect(screen.getAllByLabelText(/Your band slot/)).toHaveLength(2);
    expect(screen.getAllByLabelText(/Adversaries slot/)).toHaveLength(2);
  });

  it('adds and removes slots', async () => {
    renderSetup();
    // Wait for the roster to load so options exist.
    await screen.findAllByRole('option');
    await userEvent.click(screen.getByRole('button', { name: 'Add ally' }));
    expect(screen.getAllByLabelText(/Your band slot/)).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Remove ally' }));
    expect(screen.getAllByLabelText(/Your band slot/)).toHaveLength(2);
  });

  it('will not go below one combatant a side', async () => {
    renderSetup();
    await screen.findAllByRole('option');
    await userEvent.click(screen.getByRole('button', { name: 'Remove ally' }));
    expect(screen.getByRole('button', { name: 'Remove ally' })).toBeDisabled();
  });

  it('starts a battle with the chosen characters', async () => {
    const onStarted = renderSetup();
    await screen.findAllByRole('option');
    await userEvent.selectOptions(screen.getByLabelText('Your band slot 1'), 'kai');
    await userEvent.clear(screen.getByLabelText('Battle name'));
    await userEvent.type(screen.getByLabelText('Battle name'), 'Ruins duel');
    await userEvent.click(screen.getByRole('button', { name: 'Begin battle' }));
    expect(onStarted).toHaveBeenCalledOnce();
  });

  it('offers the live roster and survives the old defaults being deleted', async () => {
    // A roster with none of the ids SetupScreen used to hardcode.
    await saveRoster({
      characters: [
        { id: 'solo', name: 'Solo', role: 'Only', maxHp: 50, ultMax: 100, ultStart: 0,
          accentColor: '#123456', passiveText: '', deploymentText: null,
          abilities: [{ id: 'tap', name: 'Tap', kind: 'm1', damage: 1, cooldown: 0,
            description: 'Taps.', unblockablePct: 0, undodgablePct: 0, appliesEffects: [] }] },
      ],
      effects: [],
    });

    render(
      <BattleProvider><RosterProvider><SetupScreen onStarted={() => {}} /></RosterProvider></BattleProvider>,
    );

    const select = await screen.findByLabelText('Your band slot 1');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Solo']);

    // And it can actually start, rather than throwing on a missing 'monkey'.
    await userEvent.click(screen.getByRole('button', { name: 'Begin battle' }));
    expect(screen.queryByText(/Unknown character/)).toBeNull();
  });
});
