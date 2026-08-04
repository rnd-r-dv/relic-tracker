import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRegistry, type Registry } from '../../domain/registry';
import { createBattle, type CombatantPick } from '../../domain/setup';
import {
  apply, canRedo, canUndo, createSession, redo as redoSession,
  replay, undo as undoSession, type BattleSession, type LogEntry,
} from '../../domain/session';
import type { BattleAction } from '../../domain/reducer';
import type { BattleState, Combatant } from '../../domain/types';
import type { RosterData } from '../../domain/roster';
import {
  clearLastOpened, getLastOpened, loadSession, saveSession, setLastOpened,
} from '../../data/storage';

/** Coalesce rapid-fire dispatches into a single IndexedDB write. */
const AUTOSAVE_DEBOUNCE_MS = 300;

interface BattleContextValue {
  session: BattleSession | null;
  state: BattleState | null;
  log: LogEntry[];
  registry: Registry;
  dispatch(action: BattleAction): void;
  startBattle(name: string, picks: CombatantPick[], roster: RosterData): void;
  /**
   * Opens a stored battle. Resolves `true` only when the session was
   * actually replaced — a missing, unreadable or quarantined record
   * resolves `false` (and reports through `storageError`) so callers can
   * refuse to navigate to a battle view still showing the previous battle.
   * Never rejects.
   */
  loadBattle(id: string): Promise<boolean>;
  /**
   * Steps out of the live battle back to setup. Non-destructive: the save
   * stays on disk and can be reopened from the saves list. Any pending
   * debounced write is flushed first, and the boot-time auto-resume
   * pointer is cleared so a reload lands where the player actually is.
   */
  endSession(): void;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  active: Combatant | null;
  /** The most recent storage failure (autosave, resume, or load), if any. */
  storageError: unknown;
  /**
   * Routes a storage failure raised outside this provider (e.g. the saves
   * list or a delete) into the same channel the autosave uses, so every
   * storage failure in the app has exactly one place it surfaces.
   */
  reportStorageError(error: unknown): void;
  /** Clears `storageError`, e.g. after the UI has shown it to the player. */
  dismissStorageError(): void;
}

const BattleContext = createContext<BattleContextValue | null>(null);

export function useBattle(): BattleContextValue {
  const value = useContext(BattleContext);
  if (!value) throw new Error('useBattle must be used inside a BattleProvider');
  return value;
}

export function BattleProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<BattleSession | null>(null);
  const resumed = useRef(false);

  // Storage failures are not awaited by callers (dispatch/startBattle/undo/redo
  // are all synchronous from the UI's point of view), so a rejected write has
  // nowhere to go. A failure must never be silently lost, but it must also
  // never take down the battle screen — there is no error boundary in this
  // app, and this provider is the sole holder of the in-memory session, so
  // throwing during render would unmount the live battle to "handle" a
  // storage hiccup. Instead: log unconditionally (so the failure is visible
  // even if this component has already unmounted, e.g. the unmount-flush
  // path below, where the state setter becomes a no-op) and expose the error
  // through context as a non-blocking value the UI can render and dismiss.
  const [storageError, setStorageError] = useState<unknown>(null);
  const reportStorageError = useCallback((error: unknown) => {
    console.error('BattleProvider: storage operation failed', error);
    // Wrap in a functional updater so an error that happens to be a function
    // itself is stored as-is rather than invoked by React as an updater.
    setStorageError(() => error);
  }, []);
  const dismissStorageError = useCallback(() => setStorageError(null), []);

  const derived = useMemo(() => (session ? replay(session) : null), [session]);

  // The registry the open battle replays against — its own snapshot. Screens
  // read names and ability text from this, so a battle always describes
  // itself with the definitions it was played under.
  const registry = useMemo(
    () => (session
      ? createRegistry(session.roster.characters, session.roster.effects)
      : createRegistry([], [])),
    [session],
  );

  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    void (async () => {
      const id = await getLastOpened();
      if (!id) return;
      const restored = await loadSession(id);
      // Resume only into an empty provider. Both reads above are async, so a
      // battle can be started — or actions dispatched into one — while they
      // are still in flight, and a plain `setSession(restored)` would replace
      // that live battle with whatever was last on disk, silently discarding
      // the actions taken in between. Auto-resume exists to fill a void, never
      // to overwrite the battle in front of the player.
      if (restored) setSession((current) => current ?? restored);
    })().catch(reportStorageError);
  }, [reportStorageError]);

  // Debounced autosave: schedule a write on every session change, but only
  // let the most recent one land per AUTOSAVE_DEBOUNCE_MS window.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ session: BattleSession; round: number } | null>(null);

  const persistPending = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    saveSession(pending.session, { round: pending.round }).catch(reportStorageError);
  }, [reportStorageError]);

  useEffect(() => {
    if (!session || !derived) return;
    pendingRef.current = { session, round: derived.state.round };
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      persistPending();
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [session, derived, persistPending]);

  // A pending debounced write must survive unmount (app closed mid-battle) —
  // flush it immediately instead of letting the timeout evaporate.
  useEffect(() => () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      persistPending();
    }
  }, [persistPending]);

  const startBattle = useCallback((name: string, picks: CombatantPick[], roster: RosterData) => {
    const registryForSetup = createRegistry(roster.characters, roster.effects);
    const battle = createBattle({ id: `b-${Date.now()}`, name, picks }, registryForSetup);
    setSession(createSession(battle, roster));
    void setLastOpened(battle.id).catch(reportStorageError);
  }, [reportStorageError]);

  const endSession = useCallback(() => {
    // Flush before dropping the session. The unmount-flush effect above does
    // NOT cover this case: the provider stays mounted, so if the player
    // starts another battle inside the ~300ms debounce window, that new
    // session's autosave effect clears this timer and overwrites
    // `pendingRef` — and the last few actions of the battle just left are
    // gone from disk permanently.
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    persistPending();
    setSession(null);
    // Leaving is not deleting: the battle record stays put and is reopenable
    // from the saves list. Only the auto-resume pointer is cleared, so a
    // reload lands on setup — where the player actually is — instead of
    // silently walking back into the battle they just chose to leave.
    void clearLastOpened().catch(reportStorageError);
  }, [persistPending, reportStorageError]);

  // Reports rather than rejects, and answers whether the session actually
  // changed. Callers navigate on the answer: a load that failed or found
  // nothing must leave the player where they are, because the battle view
  // would otherwise render the *previous* session under the heading of the
  // one they asked for — indistinguishable from a successful load.
  const loadBattle = useCallback(async (id: string): Promise<boolean> => {
    try {
      const restored = await loadSession(id);
      if (!restored) {
        // `loadSession` returns null for a record that is missing or failed
        // validation (and was therefore quarantined). Either way the player
        // asked for a battle they cannot have, which is a failure to report.
        reportStorageError(new Error(`Battle "${id}" could not be read from this device.`));
        return false;
      }
      setSession(restored);
      await setLastOpened(id);
      return true;
    } catch (error) {
      reportStorageError(error);
      return false;
    }
  }, [reportStorageError]);

  const value: BattleContextValue = {
    session,
    state: derived?.state ?? null,
    log: derived?.log ?? [],
    registry,
    dispatch: (action) => setSession((s) => (s ? apply(s, action) : s)),
    startBattle,
    loadBattle,
    endSession,
    undo: () => setSession((s) => (s ? undoSession(s) : s)),
    redo: () => setSession((s) => (s ? redoSession(s) : s)),
    canUndo: session ? canUndo(session) : false,
    canRedo: session ? canRedo(session) : false,
    active: derived
      ? derived.state.combatants.find((c) => c.id === derived.state.activeId) ?? null
      : null,
    storageError,
    reportStorageError,
    dismissStorageError,
  };

  return <BattleContext.Provider value={value}>{children}</BattleContext.Provider>;
}
