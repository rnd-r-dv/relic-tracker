import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BattleProvider } from '../state/BattleProvider';
import { RosterProvider } from '../state/RosterProvider';
import { SetupScreen } from './SetupScreen';

// A dead IndexedDB — private browsing, exhausted quota, a corrupted database.
// `RosterProvider` deliberately reports the failure and carries on with an
// empty roster rather than unmounting, matching how `BattleProvider` treats a
// failed write: storage dying must not take the app down with it.
//
// This lives in its own file because the mock is module-level and the rest of
// the SetupScreen tests need the real store.
vi.mock('../../data/roster/store', () => ({
  loadRoster: () => Promise.reject(new Error('IndexedDB unavailable')),
  saveRoster: () => Promise.reject(new Error('IndexedDB unavailable')),
}));

describe('SetupScreen when the roster cannot be read', () => {
  it('explains itself instead of offering a battle it cannot start', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <BattleProvider><RosterProvider><SetupScreen onStarted={vi.fn()} /></RosterProvider></BattleProvider>,
    );

    expect(await screen.findByText(/roster could not be read/)).toBeInTheDocument();

    // The button is the whole problem: with no characters, every pick is
    // undefined and starting throws `Unknown character: undefined` deep in
    // createBattle. It must not be reachable.
    expect(screen.queryByRole('button', { name: 'Begin battle' })).toBeNull();
  });
});
