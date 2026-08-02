import { useCallback, useEffect, useRef, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { deleteSave, listSaves, type SaveSummary } from '../../data/storage';

export function SavesScreen({ onOpened }: { onOpened: () => void }) {
  const { state, loadBattle } = useBattle();
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Tracks a save the player just deleted so the optimistic merge below
  // doesn't re-add it before the next real change to the live battle. The
  // deletion is real the instant it's clicked — no dispatch happens while
  // the player sits on this screen, so no autosave fires and nothing should
  // resurrect the row. Cleared when the live battle's identity changes (a
  // fresh `startBattle`/`loadBattle`), since a suppression scoped to an id
  // that's no longer live has nothing left to suppress.
  const [deletedId, setDeletedId] = useState<string | null>(null);
  useEffect(() => { setDeletedId(null); }, [state?.id]);

  // Guards the `setSaves` in `refresh` below: an in-flight fetch can resolve
  // after this screen has unmounted (e.g. the player hit Load and the view
  // switched away), and setting state on an unmounted component is a no-op
  // in React 19 but still worth avoiding deliberately rather than by luck.
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const refresh = useCallback(async () => {
    const fetched = await listSaves();
    if (mountedRef.current) setSaves(fetched);
  }, []);

  // Fetch on mount, and again whenever the identity of the live battle
  // changes (a fresh `startBattle`/`loadBattle`). This is best-effort for
  // the persisted side only — it does not need to win any race, because the
  // live battle's row is rendered optimistically below straight from
  // `state`, which is known synchronously the instant `startBattle` runs,
  // well before the ~300ms debounced autosave in BattleProvider writes the
  // matching record (same id/name — see `createBattle` in domain/setup.ts
  // and `saveSession` in data/storage.ts). Once the persisted row for that
  // id does land, the dedup below prefers it (it carries the real
  // `updatedAt`), so the optimistic entry is only ever a placeholder.
  useEffect(() => { void refresh(); }, [refresh, state?.id]);

  const handleDelete = (id: string) => {
    setConfirmingId(null);
    // Set synchronously, before the delete even resolves, so the very next
    // render (still showing the pre-delete `saves`) already excludes the
    // optimistic entry for this id instead of flashing it back in.
    setDeletedId(id);
    void deleteSave(id).then(refresh);
  };

  // `state.updatedAt` is stamped once by `createBattle` and never advanced
  // by the reducer, so forwarding it here would sort a battle loaded from an
  // old save — or one that's been played a while — by its creation time
  // instead of "now". The optimistic row means "just touched", by
  // definition, so it gets the current time at merge time.
  const displayed: SaveSummary[] = state && state.id !== deletedId && !saves.some((save) => save.id === state.id)
    ? [{ id: state.id, name: state.name, round: state.round, updatedAt: Date.now() }, ...saves]
    : saves;

  return (
    <div className="screen">
      <h1 className="screen__title">Saved battles</h1>
      <p className="screen__subtitle">Stored on this device only</p>

      {displayed.length === 0 && <p className="sheet__passive">Nothing saved yet.</p>}

      {displayed.map((save) => (
        <div key={save.id} className="sheet__ability">
          <div className="sheet__ability-top">
            <span>{save.name}</span>
            <span>Round {save.round}</span>
          </div>
          <div className="battle__history">
            <button type="button" onClick={() => { void loadBattle(save.id).then(onOpened); }}>Load</button>
            {confirmingId === save.id ? (
              <button type="button" onClick={() => handleDelete(save.id)}>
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
