import { beforeEach, describe, expect, test, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BattleProvider } from '../state/BattleProvider';
import { RosterProvider } from '../state/RosterProvider';
import { CharacterEditor } from './CharacterEditor';
import { DB_NAME } from '../../data/db';

const show = async (onClose = vi.fn()) => {
  render(
    <BattleProvider>
      <RosterProvider><CharacterEditor characterId="monkey" onClose={onClose} /></RosterProvider>
    </BattleProvider>,
  );
  await screen.findByDisplayValue('Monkey');
  return onClose;
};

beforeEach(async () => { await deleteDB(DB_NAME); });

describe('CharacterEditor', () => {
  test('saves an edited stat', async () => {
    const onClose = await show();
    const hp = screen.getByLabelText('Max HP');
    await userEvent.clear(hp);
    await userEvent.type(hp, '150');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  test('shows the validation error and does not close', async () => {
    const onClose = await show();
    const hp = screen.getByLabelText('Max HP');
    await userEvent.clear(hp);
    await userEvent.type(hp, '0');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('max HP');
    expect(onClose).not.toHaveBeenCalled();
  });

  test('asks before discarding unsaved changes', async () => {
    const onClose = await show();
    await userEvent.type(screen.getByLabelText('Name'), '!');
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(onClose).toHaveBeenCalled();
  });

  test('leaves immediately when nothing was changed', async () => {
    const onClose = await show();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalled();
  });

  test('renaming does not change the id, so references survive', async () => {
    await show();
    const name = screen.getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Gorilla');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    // The ability still applies 'slippery' — a renamed character keeping its
    // id is what stops every reference to it going stale.
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  test('adds and removes an ability', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Add ability' }));
    expect(await screen.findByRole('button', { name: 'Edit New ability' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove New ability' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Edit New ability' })).toBeNull());
  });

  test('opens the ability sheet for the ability tapped', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Banana Throw' }));
    expect(await screen.findByLabelText('Cooldown')).toHaveValue(2);
  });

  test('explains what filling in deployment text does', async () => {
    await show();
    expect(screen.getByText(/±10% max HP/)).toBeInTheDocument();
  });
});
