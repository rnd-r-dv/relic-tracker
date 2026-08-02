import { useCallback, useEffect, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { deleteSave, listSaves, type SaveSummary } from '../../data/storage';

export function SavesScreen({ onOpened }: { onOpened: () => void }) {
  const { loadBattle } = useBattle();
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const refresh = useCallback(async () => setSaves(await listSaves()), []);

  // Autosave in BattleProvider is debounced (~300ms), so a save started just
  // before this screen opened may not have landed in storage yet on mount.
  // Poll briefly while the screen is open so the list catches up on its own
  // instead of requiring the player to navigate away and back.
  useEffect(() => {
    void refresh();
    const interval = setInterval(() => { void refresh(); }, 200);
    return () => clearInterval(interval);
  }, [refresh]);

  return (
    <div className="screen">
      <h1 className="screen__title">Saved battles</h1>
      <p className="screen__subtitle">Stored on this device only</p>

      {saves.length === 0 && <p className="sheet__passive">Nothing saved yet.</p>}

      {saves.map((save) => (
        <div key={save.id} className="sheet__ability">
          <div className="sheet__ability-top">
            <span>{save.name}</span>
            <span>Round {save.round}</span>
          </div>
          <div className="battle__history">
            <button type="button" onClick={() => { void loadBattle(save.id).then(onOpened); }}>Load</button>
            {confirmingId === save.id ? (
              <button
                type="button"
                onClick={() => { void deleteSave(save.id).then(refresh); setConfirmingId(null); }}
              >
                Confirm delete
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmingId(save.id)}>Delete</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
