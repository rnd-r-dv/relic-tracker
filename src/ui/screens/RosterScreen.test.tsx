import { beforeEach, describe, expect, test, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BattleProvider } from '../state/BattleProvider';
import { RosterProvider } from '../state/RosterProvider';
import { RosterScreen } from './RosterScreen';
import { DB_NAME } from '../../data/db';

const exportRosterFile = vi.fn();
const importRosterFile = vi.fn();
vi.mock('../../data/roster/fileIO', () => ({
  exportRosterFile: (...args: unknown[]) => exportRosterFile(...args),
  importRosterFile: () => importRosterFile(),
}));

// Every row carries an explicit "Edit <name>" label. Without one, the row and
// its own "Delete <name>" button would both match a /name/ query and getByRole
// would throw on the ambiguity instead of failing usefully.
const show = async (onEditCharacter = vi.fn(), onShowEffects = vi.fn()) => {
  render(
    <BattleProvider>
      <RosterProvider>
        <RosterScreen onEditCharacter={onEditCharacter} onShowEffects={onShowEffects} />
      </RosterProvider>
    </BattleProvider>,
  );
  await screen.findByRole('button', { name: 'Edit Monkey' });
  return { onEditCharacter, onShowEffects };
};

beforeEach(async () => {
  await deleteDB(DB_NAME);
  exportRosterFile.mockReset();
  importRosterFile.mockReset();
});

describe('RosterScreen', () => {
  test('lists every character', async () => {
    await show();
    expect(screen.getByRole('button', { name: 'Edit Tek Sniper' })).toBeInTheDocument();
  });

  test("shows each character's HP", async () => {
    await show();
    expect(screen.getByRole('button', { name: 'Edit Monkey' })).toHaveTextContent('120 HP');
  });

  test('opens the editor for the character tapped', async () => {
    const { onEditCharacter } = await show();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Monkey' }));
    expect(onEditCharacter).toHaveBeenCalledWith('monkey');
  });

  test('creates a character and opens it', async () => {
    const { onEditCharacter } = await show();
    await userEvent.click(screen.getByRole('button', { name: 'New character' }));
    await waitFor(() => expect(onEditCharacter).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Edit New character' })).toBeInTheDocument();
  });

  test('deletes a character only after confirmation', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Delete Monkey' }));
    expect(screen.getByRole('button', { name: 'Edit Monkey' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete Monkey' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Edit Monkey' })).toBeNull());
  });

  test('exports the roster under a dated filename', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(exportRosterFile).toHaveBeenCalled());
    const [filename, json] = exportRosterFile.mock.calls[0]!;
    expect(filename).toMatch(/^relicfighter-roster-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(json as string).characters).toHaveLength(6);
  });

  test('imports a file and replaces the roster', async () => {
    await show();
    importRosterFile.mockResolvedValue(JSON.stringify({
      formatVersion: 1,
      characters: [{
        id: 'solo', name: 'Solo', role: 'Only', maxHp: 50, ultMax: 100, ultStart: 0,
        accentColor: '#123456', passiveText: '', deploymentText: null,
        abilities: [{ id: 'tap', name: 'Tap', kind: 'm1', damage: 1, cooldown: 0,
          description: 'Taps.', unblockablePct: 0, undodgablePct: 0, appliesEffects: [] }],
      }],
      effects: [],
    }));

    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    await screen.findByRole('button', { name: 'Edit Solo' });
    expect(screen.queryByRole('button', { name: 'Edit Monkey' })).toBeNull();
  });

  test('shows the reason a bad file was refused and keeps the roster', async () => {
    await show();
    importRosterFile.mockResolvedValue('{ not json');

    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That file is not valid JSON.');
    expect(screen.getByRole('button', { name: 'Edit Monkey' })).toBeInTheDocument();
  });

  test('says nothing when the picker is cancelled', async () => {
    await show();
    importRosterFile.mockResolvedValue(null);
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(importRosterFile).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
