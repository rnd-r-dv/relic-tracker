import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { BattleScreen } from './BattleScreen';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

function Harness() {
  const { state, startBattle, dispatch } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ]);
    return null;
  }
  return (
    <>
      <button type="button" onClick={() => dispatch({
        type: 'addEffect', combatantId: 'e1', effectId: 'slippery', stacks: 2, casterId: 'p1',
      })}>
        seed
      </button>
      <BattleScreen />
    </>
  );
}

const renderBattle = () => render(<BattleProvider><Harness /></BattleProvider>);

describe('TurnStartSheet', () => {
  it('proposes decay for the combatant whose turn is beginning', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));

    expect(screen.getByRole('dialog', { name: /turn begins/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Slippery ×2 → ×1')).toBeChecked();
  });

  it('applies only the checked steps', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    await userEvent.click(screen.getByLabelText('Slippery ×2 → ×1'));
    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));

    expect(screen.getByText('Slippery ×2')).toBeInTheDocument();
    expect(screen.getByText('Void Reaper moves')).toBeInTheDocument();
  });

  it('applies every step when confirmed untouched', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));

    expect(screen.getByText('Slippery ×1')).toBeInTheDocument();
  });

  it('hands over with nothing to confirm when there is nothing pending', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    expect(screen.getByText(/Nothing to resolve/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));
    expect(screen.getByText('Void Reaper moves')).toBeInTheDocument();
  });

  it('can be dismissed without ending the turn', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Monkey moves')).toBeInTheDocument();
  });
});
