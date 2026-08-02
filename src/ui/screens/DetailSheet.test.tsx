import { useEffect, useRef } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { DetailSheet } from './DetailSheet';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

function Harness({ id = 'p1' }: { id?: string }) {
  const { state, startBattle } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ]);
    return null;
  }
  return <DetailSheet combatantId={id} onClose={() => {}} />;
}

const renderSheet = (id?: string) => render(<BattleProvider><Harness id={id} /></BattleProvider>);

describe('DetailSheet', () => {
  it('shows the character crest, HP and charge', () => {
    renderSheet();
    expect(screen.getByRole('heading', { name: 'Monkey' })).toBeInTheDocument();
    expect(screen.getByText('120 / 120')).toBeInTheDocument();
    expect(screen.getByText('25 / 100')).toBeInTheDocument();
  });

  it('subtracts HP with the stepper', async () => {
    renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Damage 5' }));
    expect(screen.getByText('115 / 120')).toBeInTheDocument();
  });

  it('heals with the stepper and never exceeds max HP', async () => {
    renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Heal 5' }));
    expect(screen.getByText('120 / 120')).toBeInTheDocument();
  });

  it('adds an effect at one stack', async () => {
    renderSheet();
    await userEvent.selectOptions(screen.getByLabelText('Add effect'), 'block');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Block ×1')).toBeInTheDocument();
  });

  it('decays a stack when its chip is tapped', async () => {
    renderSheet();
    await userEvent.selectOptions(screen.getByLabelText('Add effect'), 'block');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Block ×2')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Block ×2' }));
    expect(screen.getByText('Block ×1')).toBeInTheDocument();
  });

  it('lists abilities with their descriptions and the passive', () => {
    renderSheet();
    expect(screen.getByText('Banana Throw')).toBeInTheDocument();
    expect(screen.getByText(/Applies Slippery x2\. Cooldown 2\./)).toBeInTheDocument();
    expect(screen.getByText(/Camouflage Instinct/)).toBeInTheDocument();
  });

  it('offers a revive control only for a defeated unit', async () => {
    renderSheet();
    expect(screen.queryByRole('button', { name: 'Revive' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Damage 5' }));
    for (let i = 0; i < 23; i++) {
      await userEvent.click(screen.getByRole('button', { name: 'Damage 5' }));
    }
    expect(screen.getByText('0 / 120')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revive' })).toBeInTheDocument();
  });

  // --- casterId correctness (self-review requirement) -----------------
  //
  // removeEffect/decayEffect take no registry, so they cannot normalise
  // casterId themselves — they match on the exact value stored on the
  // ActiveEffect. A chip's onClick must pass that stored value, never the
  // currently-active combatant's id, even after the active turn has moved
  // on to someone else. This test would fail if the component instead
  // substituted `state.activeId` at click time.
  it('removes a caster-scoped effect (last stack) via its stored casterId, even after the active turn has moved on', async () => {
    function HarnessWithTurnControl() {
      const { state, startBattle, dispatch } = useBattle();
      const started = useRef(false);

      useEffect(() => {
        if (started.current) return;
        started.current = true;
        startBattle('Skirmish', [
          { characterId: 'monkey', team: 'player', slot: 1 },
          { characterId: 'void-reaper', team: 'enemy', slot: 1 },
        ]);
      }, [startBattle]);

      if (!state) return null;
      return (
        <>
          <button type="button" onClick={() => dispatch({ type: 'endTurn', steps: [] })}>
            Next actor
          </button>
          <DetailSheet combatantId="p1" onClose={() => {}} />
        </>
      );
    }

    render(<BattleProvider><HarnessWithTurnControl /></BattleProvider>);

    // Marked is caster-scoped. It's applied while p1 (Monkey) is the active
    // combatant, so it is stored with casterId 'p1'.
    await userEvent.selectOptions(screen.getByLabelText('Add effect'), 'marked');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Marked ×1')).toBeInTheDocument();

    // Hand the turn to the enemy. state.activeId is now 'e1' — a naive chip
    // handler that used the active combatant's id instead of the stored one
    // would now pass the wrong casterId and silently no-op.
    await userEvent.click(screen.getByRole('button', { name: 'Next actor' }));

    await userEvent.click(screen.getByRole('button', { name: 'Marked ×1' }));
    // The add-effect <select> still has a "Marked" option; only the chip
    // itself (a distinct button) must be gone.
    expect(screen.queryByRole('button', { name: 'Marked ×1' })).toBeNull();
  });

  it('is dismissable with the Escape key', async () => {
    const onClose = vi.fn();
    function HarnessClose() {
      const { state, startBattle } = useBattle();
      if (!state) {
        startBattle('Skirmish', [
          { characterId: 'monkey', team: 'player', slot: 1 },
          { characterId: 'void-reaper', team: 'enemy', slot: 1 },
        ]);
        return null;
      }
      return <DetailSheet combatantId="p1" onClose={onClose} />;
    }

    render(<BattleProvider><HarnessClose /></BattleProvider>);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
