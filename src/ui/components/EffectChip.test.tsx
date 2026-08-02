import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EffectChip } from './EffectChip';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';

const def = (id: string) => BUILTIN_EFFECTS.find((e) => e.id === id)!;

describe('EffectChip', () => {
  it('shows the effect name and stack count', () => {
    render(<EffectChip def={def('power-up')} stacks={2} />);
    expect(screen.getByText('Power Up ×2')).toBeInTheDocument();
  });

  it('styles buffs and debuffs differently', () => {
    const { container: buff } = render(<EffectChip def={def('block')} stacks={1} />);
    const { container: debuff } = render(<EffectChip def={def('tired')} stacks={1} />);
    expect(buff.querySelector('.chip--buff')).not.toBeNull();
    expect(debuff.querySelector('.chip--debuff')).not.toBeNull();
  });

  it('describes the per-stack rule in its title', () => {
    render(<EffectChip def={def('block')} stacks={1} />);
    expect(screen.getByTitle(/increases block chance by 25%/i)).toBeInTheDocument();
  });

  it('is a button only when it can be clicked', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<EffectChip def={def('block')} stacks={1} onClick={onClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();

    rerender(<EffectChip def={def('block')} stacks={1} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
