import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { BattleScreen } from './BattleScreen';
import { DB_NAME } from '../../data/storage';
import { BUILTIN_CHARACTERS } from '../../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';
import type { RosterData } from '../../domain/roster';

const ROSTER: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };

beforeEach(async () => { await deleteDB(DB_NAME); });

function Harness() {
  const { state, startBattle, dispatch, undo } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ], ROSTER);
    return null;
  }
  return (
    <>
      <button type="button" onClick={() => dispatch({
        type: 'addEffect', combatantId: 'e1', effectId: 'slippery', stacks: 2, casterId: 'p1',
      })}>
        seed
      </button>
      {/* Seeds every TurnStartStep kind at once on e1 (Void Reaper, 90 max
          HP): Purify ×1 strips the two dispellable debuffs added before it
          (Tired, Slippery) before they can decay, leaving Purify itself and
          Disease ×3 to decay, Disease ×2 to tick for damage, and Shadow
          Strike's cooldown to count down — exactly the effects/cooldowns
          combination `proposeTurnStart`'s own domain test uses to prove the
          designer's ordering. */}
      <button type="button" onClick={() => {
        dispatch({ type: 'addEffect', combatantId: 'e1', effectId: 'tired', stacks: 1, casterId: null });
        dispatch({ type: 'addEffect', combatantId: 'e1', effectId: 'slippery', stacks: 1, casterId: null });
        dispatch({ type: 'addEffect', combatantId: 'e1', effectId: 'purify', stacks: 1, casterId: null });
        dispatch({ type: 'addEffect', combatantId: 'e1', effectId: 'disease', stacks: 3, casterId: null });
        dispatch({ type: 'useAbility', combatantId: 'e1', abilityId: 'shadow-strike' });
      }}>
        seed-multi
      </button>
      {/* Test-only escape hatch: BattleScreen disables its own Undo button
          while the turn-start sheet is open, so this reaches `undo()`
          directly to prove the sheet's frozen snapshot — not just the
          disabled button — is what keeps an open proposal stable against a
          state change of the kind Undo/Redo produce. */}
      <button type="button" onClick={() => undo()}>force-undo</button>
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

  it('can be dismissed with Escape, without ending the turn', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    expect(screen.getByRole('dialog', { name: /turn begins/i })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Monkey moves')).toBeInTheDocument();
  });

  it('renders a multi-kind proposal in Purify, decay, cooldown, damage order', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed-multi' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));

    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual([
      'Purify ×1 → removes 2 debuffs',
      'Purify ×1 → removed',
      'Disease ×3 → ×2',
      'Shadow Strike ready in 2',
      'Disease ×2 → 10 damage',
    ]);
  });

  it('freezes the proposal against a state change while the sheet is open', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));

    const checkbox = screen.getByLabelText('Slippery ×2 → ×1');
    await userEvent.click(checkbox); // drop the decay step
    expect(checkbox).not.toBeChecked();

    // Simulate the exact kind of state change Undo/Redo produce, reaching
    // past BattleScreen's disabled Undo button straight at the session.
    await userEvent.click(screen.getByRole('button', { name: 'force-undo' }));

    // A live-recomputed proposal (the bug) would now see zero effects on the
    // up-next combatant and collapse to "Nothing to resolve", silently
    // discarding the player's still-open edit. The frozen snapshot must
    // still show the same single step, still unchecked.
    expect(screen.getByLabelText('Slippery ×2 → ×1')).not.toBeChecked();
    expect(screen.queryByText(/Nothing to resolve/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));
    expect(screen.getByText('Void Reaper moves')).toBeInTheDocument();
  });
});
