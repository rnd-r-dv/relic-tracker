import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import App from './App';
import { DB_NAME, saveSession } from '../data/storage';
import { createSession } from '../domain/session';
import { createBattle } from '../domain/setup';
import { createRegistry } from '../domain/registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';

beforeEach(async () => { await deleteDB(DB_NAME); });

const beginBattle = async () => {
  render(<App />);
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
  await saveSession(createSession(battle), { round: 1 }, 0);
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
});
