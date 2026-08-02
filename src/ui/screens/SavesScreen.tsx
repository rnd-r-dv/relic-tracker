import { useCallback, useEffect, useRef, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { deleteSave, listSaves, type SaveSummary } from '../../data/storage';

export function SavesScreen({ onOpened }: { onOpened: () => void }) {
  const { state, loadBattle, reportStorageError } = useBattle();
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Tracks every save the player has deleted this mount so the optimistic
  // merge below doesn't re-add any of them before the next real change to
  // the live battle. A `Set` rather than a single id: deleting a second row
  // (even one unrelated to the live battle) must not clobber the
  // suppression of a first, or the first's optimistic entry comes back —
  // fully interactive with Load and Delete — even though it was
  // deliberately deleted. Deletion is real the instant it's clicked — no
  // dispatch happens while the player sits on this screen, so no autosave
  // fires and nothing should resurrect a suppressed row. Cleared wholesale
  // when the live battle's identity changes (a fresh
  // `startBattle`/`loadBattle`), since suppressions scoped to a battle
  // that's no longer live have nothing left to suppress.
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => { setDeletedIds(new Set()); }, [state?.id]);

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
  // A failed list must not read as "no saves on this device" — that is the
  // one message on this screen a player would act on destructively.
  useEffect(() => { void refresh().catch(reportStorageError); }, [refresh, state?.id, reportStorageError]);

  const handleDelete = (id: string) => {
    setConfirmingId(null);
    // Add synchronously, before the delete even resolves, so the very next
    // render (still showing the pre-delete `saves`) already excludes the
    // optimistic entry for this id instead of flashing it back in. This
    // only ever grows the suppression set here — it never filters `saves`
    // itself, so a row that's genuinely re-persisted later (the player
    // returns to the battle and acts, triggering a fresh autosave) is free
    // to reappear once it lands.
    setDeletedIds((current) => new Set(current).add(id));
    // The refresh runs in a `finally` so it happens even when the delete
    // itself failed: the record is then still on disk and the re-fetched
    // list puts its row back, rather than leaving the player looking at a
    // screen that claims a save is gone when it isn't. Either failure is
    // reported through the provider's single error channel.
    void (async () => {
      try {
        await deleteSave(id);
      } finally {
        await refresh();
      }
    })().catch(reportStorageError);
  };

  // `state.updatedAt` is stamped once by `createBattle` and never advanced
  // by the reducer, so it doesn't reflect "last touched". Nothing on this
  // screen sorts by it (the optimistic entry is always prepended first
  // regardless), but stamping the optimistic row with the current time at
  // merge time is still the honest value for what "just touched" means.
  const displayed: SaveSummary[] = state && !deletedIds.has(state.id) && !saves.some((save) => save.id === state.id)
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
            {/* Navigate only when the session was genuinely replaced —
                `loadBattle` reports its own failures and answers false. */}
            <button
              type="button"
              onClick={() => {
                void loadBattle(save.id)
                  .then((opened) => { if (opened) onOpened(); })
                  .catch(reportStorageError);
              }}
            >
              Load
            </button>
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
