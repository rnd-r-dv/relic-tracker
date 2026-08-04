import { describe, expect, test, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AbilityEditor } from './AbilityEditor';
import type { AbilityDef, EffectDef } from '../../domain/types';

const effects: EffectDef[] = [
  { id: 'tired', name: 'Tired', kind: 'debuff', perStackText: 'Slows.', maxStacks: 3,
    dispellable: true, decaysOnTurnStart: true, casterScoped: false, removedWhenCasterDies: false },
];

const baseAbility: AbilityDef = {
  id: 'poke', name: 'Poke', kind: 'ability', damage: 10, cooldown: 2,
  description: 'Pokes.', unblockablePct: 0, undodgablePct: 0, appliesEffects: [],
};

// The editor is a controlled component, so the harness must hold the ability
// in state: a bare vi.fn() onChange would let React snap the input back to
// the old prop between keystrokes and userEvent could never type a new value.
const show = (over: Partial<AbilityDef> = {}, onChange = vi.fn()) => {
  const Harness = () => {
    const [ability, setAbility] = useState({ ...baseAbility, ...over });
    return (
      <AbilityEditor
        ability={ability}
        effects={effects}
        onChange={(next) => { setAbility(next); onChange(next); }}
        onClose={vi.fn()}
      />
    );
  };
  render(<Harness />);
  return onChange;
};

describe('AbilityEditor', () => {
  test('edits the damage', async () => {
    const onChange = show();
    const input = screen.getByLabelText('Damage');
    await userEvent.clear(input);
    await userEvent.type(input, '45');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ damage: 45 }));
  });

  test('treats a cleared damage box as no damage rather than zero', async () => {
    const onChange = show();
    await userEvent.clear(screen.getByLabelText('Damage'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ damage: null }));
  });

  test('hides cooldown for a basic attack, which cannot have one', async () => {
    show({ kind: 'm1', cooldown: 0 });
    expect(screen.queryByLabelText('Cooldown')).toBeNull();
  });

  test('zeroes the cooldown when the kind changes to ultimate', async () => {
    const onChange = show();
    await userEvent.selectOptions(screen.getByLabelText('Kind'), 'ult');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'ult', cooldown: 0 }));
  });

  test('adds an applied effect', async () => {
    const onChange = show();
    await userEvent.click(screen.getByRole('button', { name: 'Add effect' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
      appliesEffects: [{ effectId: 'tired', stacks: 1, target: 'target' }],
    }));
  });

  test('removes an applied effect', async () => {
    const onChange = show({ appliesEffects: [{ effectId: 'tired', stacks: 2, target: 'self' }] });
    await userEvent.click(screen.getByRole('button', { name: 'Remove Tired' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ appliesEffects: [] }));
  });

  test('says so when there are no effects to apply', () => {
    render(<AbilityEditor ability={baseAbility} effects={[]} onChange={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('No effects defined yet.')).toBeInTheDocument();
  });
});
