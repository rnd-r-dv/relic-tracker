import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatBar } from './StatBar';

describe('StatBar', () => {
  it('exposes its value to assistive tech', () => {
    render(<StatBar kind="hp" value={45} max={100} label="Vitality" />);
    const meter = screen.getByRole('meter', { name: 'Vitality' });
    expect(meter).toHaveAttribute('aria-valuenow', '45');
    expect(meter).toHaveAttribute('aria-valuemax', '100');
  });

  it('marks HP below 40% as low', () => {
    const { container } = render(<StatBar kind="hp" value={30} max={100} label="Vitality" />);
    expect(container.querySelector('.bar--low')).not.toBeNull();
  });

  it('does not mark a healthy bar as low', () => {
    const { container } = render(<StatBar kind="hp" value={90} max={100} label="Vitality" />);
    expect(container.querySelector('.bar--low')).toBeNull();
  });

  it('clamps overfilled values to the maximum width', () => {
    const { container } = render(<StatBar kind="charge" value={150} max={100} label="Charge" />);
    expect(container.querySelector<HTMLElement>('.bar__fill')!.style.width).toBe('100%');
  });
});
