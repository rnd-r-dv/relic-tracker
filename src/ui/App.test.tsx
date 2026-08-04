import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import App from './App';
import { DB_NAME, saveSession } from '../data/storage';
import * as storage from '../data/storage';
import { createSession } from '../domain/session';
import { createBattle } from '../domain/setup';
import { createRegistry } from '../domain/registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import { runBackHandlers, clearBackHandlers } from './native/backHandlers';

beforeEach(async () => { await deleteDB(DB_NAME); });

const beginBattle = async () => {
  render(<App />);
  // Wait for the roster to load so the setup selects have options.
  await screen.findAllByRole('option');
  // The new default leads with Tek Sniper; these tests need Monkey active
  // first, so lead the player band with Monkey instead.
  await userEvent.selectOptions(screen.getByLabelText('Your band slot 1'), 'monkey');
  await userEvent.click(await screen.findByRole('button', { name: 'Begin battle' }));
};

// A save already sitting in storage, independent of whatever battle App
// starts live — used to exercise deleting a second, unrelated row.
const seedSave = async (id: string, name: string) => {
  const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);
  const battle = createBattle({
    id, name,
    picks: [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ],
  }, registry, 0);
  await saveSession(createSession(battle, { characters: BUILTIN_CHARACTERS, effects: BUILTIN_EFFECTS }), { round: 1 }, 0);
};

describe('App', () => {
  it('opens on setup when there is no battle', async () => {
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Begin battle' })).toBeInTheDocument();
  });

  it('shows the battle after setup', async () => {
    await beginBattle();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
  });

  it('switches to the log and back', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText(/No entries yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Battle' }));
    expect(screen.getByText('Round 1')).toBeInTheDocument();
  });

  it('records actions in the log newest first', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: /Banana Throw/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText('Monkey uses Banana Throw')).toBeInTheDocument();
  });

  it('lists the battle under saves', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Saves' }));
    expect(await screen.findByText(/Skirmish/)).toBeInTheDocument();
  });

  it('deletes the active battle and keeps it gone', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Saves' }));
    await screen.findByText(/Skirmish/);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    // `handleDelete` fires the IndexedDB delete and the follow-up refresh
    // without the click handler awaiting them, so the row is only guaranteed
    // gone once the post-delete list has actually landed. Wait for that
    // settled DOM first — asserting absence straight after the click passes
    // or fails on whether the round trip happened to finish inside
    // userEvent's act flush, which is CPU-load dependent.
    expect(await screen.findByText(/Nothing saved yet/)).toBeInTheDocument();
    expect(screen.queryByText(/Skirmish/)).not.toBeInTheDocument();
  });

  it('deleting a second save does not resurrect the first deleted active battle', async () => {
    await seedSave('b-ambush', 'Ambush');
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Saves' }));
    await screen.findByText(/Skirmish/);
    await screen.findByText(/Ambush/);

    const skirmishRow = screen.getByText(/Skirmish/).closest('.sheet__ability') as HTMLElement;
    await userEvent.click(within(skirmishRow).getByRole('button', { name: 'Delete' }));
    await userEvent.click(within(skirmishRow).getByRole('button', { name: 'Confirm delete' }));
    expect(screen.queryByText(/Skirmish/)).not.toBeInTheDocument();

    const ambushRow = screen.getByText(/Ambush/).closest('.sheet__ability') as HTMLElement;
    await userEvent.click(within(ambushRow).getByRole('button', { name: 'Delete' }));
    await userEvent.click(within(ambushRow).getByRole('button', { name: 'Confirm delete' }));

    // Neither row should be showing, and in particular the already-deleted
    // active battle ("Skirmish") must not have come back just because a
    // second, unrelated save was deleted afterward. The empty-list message
    // is awaited first: it is the observable proof that the delete and its
    // refresh have both landed, so the two absence assertions below are made
    // against the settled DOM rather than racing the IndexedDB round trip.
    expect(await screen.findByText(/Nothing saved yet/)).toBeInTheDocument();
    expect(screen.queryByText(/Skirmish/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ambush/)).not.toBeInTheDocument();
  });

  // --- the route back to setup ---------------------------------------
  //
  // Without this the app is a one-battle app: nothing ever sets the session
  // back to null, so the only way to a second battle was to delete the
  // current one and manually reload the page — not an affordance that
  // exists in an installed standalone PWA.
  it('starts a new battle from a live session without destroying the one being left', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: /Banana Throw/ }));

    // Guarded: the first tap only arms the confirmation. The player is still
    // in the battle.
    await userEvent.click(screen.getByRole('button', { name: 'New battle' }));
    expect(screen.getByRole('heading', { name: 'Round 1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm new battle' }));
    expect(screen.getByRole('button', { name: 'Begin battle' })).toBeInTheDocument();

    // The battle just left is still saved, and reopens with its history.
    await userEvent.click(screen.getByRole('button', { name: 'Saves' }));
    const row = (await screen.findByText(/Skirmish/)).closest('.sheet__ability') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Load' }));
    expect(await screen.findByRole('heading', { name: 'Round 1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText('Monkey uses Banana Throw')).toBeInTheDocument();
  });

  // --- storage failures must be visible ------------------------------
  //
  // BattleProvider deliberately does not throw on a failed write (that
  // would unmount the live battle to report a storage hiccup), so the
  // shell is the only thing standing between a failed autosave and the
  // player believing their battle is safely stored.
  it('shows a dismissible banner when a save fails', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(storage, 'saveSession').mockRejectedValue(new Error('disk full'));

    await beginBattle();

    expect(await screen.findByText(/Progress may not be stored on this device/))
      .toBeInTheDocument();
    // The underlying reason is surfaced too, so a bug report can name it.
    expect(screen.getByText(/disk full/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/Progress may not be stored on this device/)).toBeNull();
    quiet.mockRestore();
  });

  it('keeps the player on Saves and reports the failure when a load fails', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    await seedSave('b-ambush', 'Ambush');
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Saves' }));
    const ambushRow = (await screen.findByText(/Ambush/)).closest('.sheet__ability') as HTMLElement;

    vi.spyOn(storage, 'loadSession').mockRejectedValueOnce(new Error('db unreadable'));
    await userEvent.click(within(ambushRow).getByRole('button', { name: 'Load' }));

    // A failed load must not navigate: doing so would show the *previous*
    // battle under the heading of the one the player asked for.
    expect(await screen.findByText(/Progress may not be stored on this device/))
      .toBeInTheDocument();
    expect(screen.getByText('Saved battles')).toBeInTheDocument();
    expect(screen.queryByText(/moves$/)).toBeNull();
    quiet.mockRestore();
  });
});

describe('back press navigation', () => {
  beforeEach(() => clearBackHandlers());

  it('returns to the battle view from the log', async () => {
    const user = userEvent.setup();
    await beginBattle();

    await user.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByRole('button', { name: 'Log' })).toHaveAttribute('aria-current', 'page');

    let consumed = false;
    act(() => { consumed = runBackHandlers(); });

    expect(consumed).toBe(true);
    expect(await screen.findByRole('button', { name: /End turn/ })).toBeInTheDocument();
  });

  it('cancels a pending new-battle confirmation', async () => {
    const user = userEvent.setup();
    await beginBattle();

    await user.click(screen.getByRole('button', { name: 'New battle' }));
    expect(screen.getByRole('button', { name: 'Confirm new battle' })).toBeInTheDocument();

    let consumed = false;
    act(() => { consumed = runBackHandlers(); });

    expect(consumed).toBe(true);
    expect(screen.queryByRole('button', { name: 'Confirm new battle' })).not.toBeInTheDocument();
  });

  it('declines the press on the bare battle view', async () => {
    await beginBattle();
    expect(runBackHandlers()).toBe(false);
  });

  it('reaches the roster and comes back one level at a time on back', async () => {
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Roster' }));
    await screen.findByRole('heading', { name: 'Roster' });

    await userEvent.click(screen.getByRole('button', { name: 'Edit Monkey' }));
    await screen.findByDisplayValue('Monkey');

    // Back leaves the editor for the list, not the app.
    expect(runBackHandlers()).toBe(true);
    await screen.findByRole('heading', { name: 'Roster' });

    // And again leaves the roster for the battle view.
    expect(runBackHandlers()).toBe(true);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Roster' })).toBeNull());
  });
});

afterEach(() => { vi.restoreAllMocks(); });
