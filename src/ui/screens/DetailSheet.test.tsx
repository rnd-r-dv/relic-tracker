import { useEffect, useRef } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { DetailSheet } from './DetailSheet';
import { DB_NAME } from '../../data/storage';
import { BUILTIN_CHARACTERS } from '../../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';
import type { RosterData } from '../../domain/roster';

const ROSTER: RosterData = { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS };

beforeEach(async () => { await deleteDB(DB_NAME); });

/**
 * Attribution moves a charge bar on a unit the sheet is not showing, and
 * "one action, not N" is a claim about the action list rather than the DOM,
 * so both need to be observable from outside the sheet.
 */
function Probe() {
  const { state, log } = useBattle();
  if (!state) return null;
  return (
    <div>
      <span data-testid="log-length">{log.length}</span>
      {state.combatants.map((c) => (
        <span key={c.id} data-testid={`charge-${c.id}`}>{c.ultCharge}</span>
      ))}
    </div>
  );
}

const chargeOf = (id: string) => Number(screen.getByTestId(`charge-${id}`).textContent);
const logLength = () => Number(screen.getByTestId('log-length').textContent);

function Harness({ id = 'p1' }: { id?: string }) {
  const { state, startBattle } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ], ROSTER);
    return null;
  }
  return (
    <>
      <Probe />
      <DetailSheet combatantId={id} onClose={() => {}} />
    </>
  );
}

const renderSheet = (id?: string) => render(<BattleProvider><Harness id={id} /></BattleProvider>);

const SOURCE_LABEL = 'Dealt by / healed by';
const enterAmount = async (amount: string) => {
  const field = screen.getByLabelText('Exact amount');
  await userEvent.clear(field);
  if (amount) await userEvent.type(field, amount);
};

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

  // --- attribution ("dealt by" / "healed by") -------------------------
  //
  // `applyDamage` grants charge-for-damage-dealt only when `sourceId` is
  // set, and `heal` charges only a named `healerId`. Before this existed no
  // UI call site passed either, so the victim accrued charge and the
  // attacker never did — the bars read authoritative and were wrong.

  it('defaults the source to the active combatant, never to the target', () => {
    // Monkey (p1) is active; the sheet is showing Void Reaper (e1).
    renderSheet('e1');
    expect((screen.getByLabelText(SOURCE_LABEL) as HTMLSelectElement).value).toBe('p1');
  });

  it('falls back to unattributed when the active combatant is the target', () => {
    renderSheet('p1');
    expect((screen.getByLabelText(SOURCE_LABEL) as HTMLSelectElement).value).toBe('');
  });

  it('does not offer the target as its own source', () => {
    renderSheet('e1');
    const select = screen.getByLabelText(SOURCE_LABEL);
    expect(within(select).getByRole('option', { name: 'Monkey' })).toBeInTheDocument();
    expect(within(select).queryByRole('option', { name: 'Void Reaper' })).toBeNull();
  });

  it('moves both charge bars when damage is attributed', async () => {
    renderSheet('e1');
    const before = { target: chargeOf('e1'), source: chargeOf('p1') };

    await enterAmount('35');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));

    expect(screen.getByText('55 / 90')).toBeInTheDocument();
    // 35 damage dealt = 3 × CHARGE_RULES.perTenDamage = 6, to each side.
    expect(chargeOf('e1')).toBe(before.target + 6);
    expect(chargeOf('p1')).toBe(before.source + 6);
  });

  it('moves only the target’s charge bar when unattributed', async () => {
    renderSheet('e1');
    const before = { target: chargeOf('e1'), source: chargeOf('p1') };

    await userEvent.selectOptions(screen.getByLabelText(SOURCE_LABEL), '');
    await enterAmount('35');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));

    expect(chargeOf('e1')).toBe(before.target + 6);
    expect(chargeOf('p1')).toBe(before.source);
  });

  it('keeps the chosen source across taps', async () => {
    renderSheet('e1');
    const source = chargeOf('p1');

    // Deliberately move off the default, then act twice without re-picking.
    await userEvent.selectOptions(screen.getByLabelText(SOURCE_LABEL), '');
    await enterAmount('20');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));

    expect(screen.getByText('50 / 90')).toBeInTheDocument();
    expect(chargeOf('p1')).toBe(source);
    expect((screen.getByLabelText(SOURCE_LABEL) as HTMLSelectElement).value).toBe('');
  });

  it('charges the named healer when healing', async () => {
    renderSheet('e1');
    await enterAmount('35');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));
    const source = chargeOf('p1');

    await enterAmount('20');
    await userEvent.click(screen.getByRole('button', { name: 'Heal' }));

    expect(screen.getByText('75 / 90')).toBeInTheDocument();
    expect(chargeOf('p1')).toBe(source + 10); // CHARGE_RULES.heal
  });

  it('attributes the ±1/±5 steppers to the same source', async () => {
    renderSheet('e1');
    await enterAmount('35');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));
    const source = chargeOf('p1');

    // Healing grants the healer a flat CHARGE_RULES.heal, so a +5 stepper
    // tap is observable where a −5 tap would not be (5 damage rounds to 0
    // charge). This pins that the steppers go through the same attribution
    // as the exact-amount buttons.
    await userEvent.click(screen.getByRole('button', { name: 'Heal 5' }));

    expect(screen.getByText('60 / 90')).toBeInTheDocument();
    expect(chargeOf('p1')).toBe(source + 10);
  });

  // --- exact amount entry ---------------------------------------------

  it('applies an exact amount as a single action', async () => {
    renderSheet('e1');
    expect(logLength()).toBe(0);

    await enterAmount('90');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));

    // One action, therefore one log entry and one undo step — not the 18
    // taps of "Damage 5" the stepper would have needed.
    expect(screen.getByText('0 / 90')).toBeInTheDocument();
    expect(logLength()).toBe(1);
  });

  it('rejects non-positive and non-numeric amounts without dispatching', async () => {
    renderSheet('e1');

    for (const bad of ['0', '-5', 'abc', '2.5', '']) {
      await enterAmount(bad);
      await userEvent.click(screen.getByRole('button', { name: 'Damage' }));
      await userEvent.click(screen.getByRole('button', { name: 'Heal' }));
    }

    expect(screen.getByText('90 / 90')).toBeInTheDocument();
    expect(logLength()).toBe(0);
  });

  // --- revive charge ---------------------------------------------------
  //
  // The spec lists "+25 reviving" among the actor-side charge sources, and
  // the plan explicitly parked it on the UI: "`setAlive` back to true is a
  // revive: it grants the reviver nothing (the UI dispatches `addCharge`
  // for that)". `CHARGE_RULES.revive` had no reader anywhere until now.

  const killTarget = async () => {
    await userEvent.selectOptions(screen.getByLabelText(SOURCE_LABEL), '');
    await enterAmount('90');
    await userEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(screen.getByText('0 / 90')).toBeInTheDocument();
  };

  it('grants the reviver CHARGE_RULES.revive', async () => {
    renderSheet('e1');
    await killTarget();
    const reviver = chargeOf('p1');

    await userEvent.selectOptions(screen.getByLabelText(SOURCE_LABEL), 'p1');
    await userEvent.click(screen.getByRole('button', { name: 'Revive' }));

    expect(screen.getByText('1 / 90')).toBeInTheDocument();
    expect(chargeOf('p1')).toBe(reviver + 25);
  });

  it('revives without granting charge when the reviver is unattributed', async () => {
    renderSheet('e1');
    await killTarget();
    const reviver = chargeOf('p1');
    const revived = chargeOf('e1');

    await userEvent.click(screen.getByRole('button', { name: 'Revive' }));

    expect(screen.getByText('1 / 90')).toBeInTheDocument();
    expect(chargeOf('p1')).toBe(reviver);
    // In particular the charge does not silently land on the revived unit
    // instead: the spec credits the actor, and there is no actor here.
    expect(chargeOf('e1')).toBe(revived);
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
        ], ROSTER);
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
        ], ROSTER);
        return null;
      }
      return <DetailSheet combatantId="p1" onClose={onClose} />;
    }

    render(<BattleProvider><HarnessClose /></BattleProvider>);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
