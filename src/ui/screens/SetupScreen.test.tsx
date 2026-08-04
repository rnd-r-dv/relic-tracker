import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider } from '../state/BattleProvider';
import { SetupScreen } from './SetupScreen';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

const renderSetup = (onStarted = vi.fn()) => {
  render(<BattleProvider><SetupScreen onStarted={onStarted} /></BattleProvider>);
  return onStarted;
};

describe('SetupScreen', () => {
  it('defaults to two combatants a side', () => {
    renderSetup();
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
});
