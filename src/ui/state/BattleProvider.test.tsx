import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from './BattleProvider';
import { DB_NAME, listSaves } from '../../data/storage';
import * as storage from '../../data/storage';
import type { BattleAction } from '../../domain/reducer';

beforeEach(async () => {
  await deleteDB(DB_NAME);
});

let control: ReturnType<typeof useBattle>;

function Probe() {
  control = useBattle();
  const monkey = control.state?.combatants.find((c) => c.id === 'p1');
  return (
    <div>
      <span data-testid="hp">{monkey ? monkey.hp : 'none'}</span>
      <span data-testid="active">{control.active?.id ?? 'none'}</span>
      <span data-testid="log">{control.log.length}</span>
    </div>
  );
}

const startBattle = () =>
  act(() => {
    control.startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ]);
  });

const send = (action: BattleAction) => act(() => control.dispatch(action));

describe('BattleProvider', () => {
  it('starts with no battle', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    expect(screen.getByTestId('hp')).toHaveTextContent('none');
  });

  it('starts a battle and exposes the active combatant', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    expect(screen.getByTestId('hp')).toHaveTextContent('120');
    expect(screen.getByTestId('active')).toHaveTextContent('p1');
  });

  it('applies dispatched actions and records them in the log', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
    expect(screen.getByTestId('log')).toHaveTextContent('1');
  });

  it('undoes and redoes', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    act(() => control.undo());
    expect(screen.getByTestId('hp')).toHaveTextContent('120');
    act(() => control.redo());
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
  });

  it('autosaves the session', async () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    await waitFor(async () => expect((await listSaves()).map((s) => s.name)).toEqual(['Skirmish']));
  });

  it('reloads a saved battle', async () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    const id = control.state!.id;
    await waitFor(async () => expect(await listSaves()).toHaveLength(1));

    await act(async () => { await control.loadBattle(id); });
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
  });

  it('throws when used outside a provider', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/BattleProvider/);
    quiet.mockRestore();
  });

  it('flushes a pending debounced write on unmount instead of losing it', async () => {
    const { unmount } = render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });

    // Unmount well inside the debounce window: if the pending write were
    // simply dropped (rather than flushed), listSaves() would stay empty.
    unmount();

    await waitFor(async () => expect(await listSaves()).toHaveLength(1));
  });

  it('coalesces rapid dispatches into a single debounced write', () => {
    vi.useFakeTimers();
    const saveSpy = vi.spyOn(storage, 'saveSession').mockResolvedValue(undefined);
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 10 });
    send({ type: 'damage', combatantId: 'p1', amount: 10 });
    send({ type: 'damage', combatantId: 'p1', amount: 10 });

    // Nothing has landed yet: every dispatch restarts the debounce timer.
    expect(saveSpy).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(300); });

    expect(saveSpy).toHaveBeenCalledTimes(1);

    // Restore real timers before this test's component is torn down: an
    // in-flight fake-indexeddb transaction left stalled under a fake clock
    // during unmount can block a later `deleteDB` indefinitely.
    saveSpy.mockRestore();
    vi.useRealTimers();
  });

  it('surfaces a failed write without crashing, and clears on dismissal', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const saveSpy = vi.spyOn(storage, 'saveSession').mockRejectedValueOnce(new Error('disk full'));

    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });

    await waitFor(() => expect(control.storageError).toBeTruthy());
    expect(consoleSpy).toHaveBeenCalled();

    // The point of the fix: a failed write must not take the battle screen
    // down with it. The session stays live and interactive.
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    expect(screen.getByTestId('hp')).toHaveTextContent('80');

    act(() => control.dismissStorageError());
    expect(control.storageError).toBeNull();

    saveSpy.mockRestore();
    consoleSpy.mockRestore();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
