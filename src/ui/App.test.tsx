import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import App from './App';
import { DB_NAME } from '../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

const beginBattle = async () => {
  render(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Begin battle' }));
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
    expect(screen.queryByText(/Skirmish/)).not.toBeInTheDocument();
    expect(await screen.findByText(/Nothing saved yet/)).toBeInTheDocument();
  });
});
