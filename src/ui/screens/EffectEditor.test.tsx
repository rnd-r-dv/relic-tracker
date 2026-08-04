import { beforeEach, describe, expect, test, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BattleProvider } from '../state/BattleProvider';
import { RosterProvider } from '../state/RosterProvider';
import { EffectEditor } from './EffectEditor';
import { DB_NAME } from '../../data/db';

const show = async (onClose = vi.fn()) => {
  render(
    <BattleProvider><RosterProvider><EffectEditor onClose={onClose} /></RosterProvider></BattleProvider>,
  );
  await screen.findByRole('button', { name: 'Edit Slippery' });
  return onClose;
};

beforeEach(async () => { await deleteDB(DB_NAME); });

describe('EffectEditor', () => {
  test('lists the effects', async () => {
    await show();
    expect(screen.getByRole('button', { name: 'Edit Camouflage' })).toBeInTheDocument();
  });

  test('edits and saves an effect', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Slippery' }));

    const text = screen.getByLabelText('Per stack');
    await userEvent.clear(text);
    await userEvent.type(text, '20% chance to miss your turn.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByLabelText('Per stack')).toBeNull());
    expect(screen.getByRole('button', { name: 'Edit Slippery' })).toBeInTheDocument();
  });

  test('creates a new effect', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'New effect' }));
    const name = screen.getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Frostbite');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: 'Edit Frostbite' })).toBeInTheDocument();
  });

  test('refuses to delete an effect an ability still applies, naming it', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Delete Slippery' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete Slippery' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Monkey');
    expect(screen.getByRole('button', { name: 'Edit Slippery' })).toBeInTheDocument();
  });

  test('toggles a flag', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Slippery' }));
    const box = screen.getByLabelText('Decays at turn start');
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(box).not.toBeChecked();
  });
});
