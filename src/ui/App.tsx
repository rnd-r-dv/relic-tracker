import { useState } from 'react';
import { BattleProvider, useBattle } from './state/BattleProvider';
import { RosterProvider } from './state/RosterProvider';
import { BattleScreen } from './screens/BattleScreen';
import { SetupScreen } from './screens/SetupScreen';
import { LogScreen } from './screens/LogScreen';
import { SavesScreen } from './screens/SavesScreen';
import { RosterScreen } from './screens/RosterScreen';
import { CharacterEditor } from './screens/CharacterEditor';
import { EffectEditor } from './screens/EffectEditor';
import { useBackHandler } from './native/useBackHandler';
import { NativeBack } from './native/NativeBack';
import './screens/Nav.css';

type View = 'battle' | 'log' | 'saves' | 'roster';

/**
 * The single place a storage failure becomes visible. `BattleProvider`
 * deliberately never throws on a failed write — that would unmount the live
 * battle to report a storage hiccup — so without this banner a failed
 * autosave is completely silent and the player keeps playing a battle that
 * is no longer being persisted.
 */
function StorageBanner() {
  const { storageError, dismissStorageError } = useBattle();
  if (storageError === null || storageError === undefined) return null;

  const detail = storageError instanceof Error
    ? storageError.message
    : typeof storageError === 'string' ? storageError : null;

  return (
    <div className="banner" role="alert">
      <p className="banner__text">
        Storage error — the last save or load did not complete.
        Progress may not be stored on this device.
      </p>
      {detail && <p className="banner__detail">{detail}</p>}
      <button type="button" className="banner__dismiss" onClick={dismissStorageError}>
        Dismiss
      </button>
    </div>
  );
}

function Shell() {
  const { state, endSession } = useBattle();
  const [view, setView] = useState<View>('battle');
  // Two-step confirmation, matching the Delete → Confirm delete pattern on
  // the saves screen. Starting a new battle destroys nothing, but it does
  // drop the player out of the battle in front of them, and the only way
  // back is through Saves — worth one deliberate tap.
  const [confirmingNew, setConfirmingNew] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<string | null>(null);
  const [showingEffects, setShowingEffects] = useState(false);

  // Runs only if BattleScreen declined the press, so any open sheet has
  // already had its chance. Never exits the app — NativeBack owns that.
  useBackHandler(() => {
    if (confirmingNew) { setConfirmingNew(false); return true; }
    // These are only ever set while view === 'roster' (go() clears them), but
    // guarding on the view keeps a stray press on another tab well-behaved.
    if (view === 'roster' && editingCharacter) { setEditingCharacter(null); return true; }
    if (view === 'roster' && showingEffects) { setShowingEffects(false); return true; }
    if (view !== 'battle') { setView('battle'); return true; }
    return false;
  });

  // With no live battle, Battle and Log have nothing to render, so the
  // 'battle' view falls back to setup. Saves stays reachable either way:
  // without it "New battle" would be a one-way door out of the battle the
  // player just left.
  const showSetup = !state && view !== 'saves' && view !== 'roster';

  const go = (target: View) => {
    setConfirmingNew(false);
    setEditingCharacter(null);
    setShowingEffects(false);
    setView(target);
  };

  return (
    <>
      <StorageBanner />
      <nav className="nav">
        {state ? (
          <>
            <button type="button" aria-current={view === 'battle' ? 'page' : undefined} onClick={() => go('battle')}>
              Battle
            </button>
            <button type="button" aria-current={view === 'log' ? 'page' : undefined} onClick={() => go('log')}>
              Log
            </button>
          </>
        ) : (
          <button type="button" aria-current={showSetup ? 'page' : undefined} onClick={() => go('battle')}>
            Setup
          </button>
        )}

        <button type="button" aria-current={view === 'saves' ? 'page' : undefined} onClick={() => go('saves')}>
          Saves
        </button>

        <button type="button" aria-current={view === 'roster' ? 'page' : undefined} onClick={() => go('roster')}>
          Roster
        </button>

        {state && (confirmingNew ? (
          <>
            <button
              type="button"
              onClick={() => { setConfirmingNew(false); endSession(); setView('battle'); }}
            >
              Confirm new battle
            </button>
            <button type="button" onClick={() => setConfirmingNew(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmingNew(true)}>New battle</button>
        ))}
      </nav>

      {showSetup && <SetupScreen onStarted={() => setView('battle')} />}
      {state && view === 'battle' && <BattleScreen />}
      {state && view === 'log' && <LogScreen />}
      {view === 'saves' && <SavesScreen onOpened={() => setView('battle')} />}
      {view === 'roster' && editingCharacter && (
        <CharacterEditor characterId={editingCharacter} onClose={() => setEditingCharacter(null)} />
      )}
      {view === 'roster' && !editingCharacter && showingEffects && (
        <EffectEditor onClose={() => setShowingEffects(false)} />
      )}
      {view === 'roster' && !editingCharacter && !showingEffects && (
        <RosterScreen onEditCharacter={setEditingCharacter} onShowEffects={() => setShowingEffects(true)} />
      )}
    </>
  );
}

export default function App() {
  return (
    <BattleProvider>
      <RosterProvider>
        <NativeBack />
        <Shell />
      </RosterProvider>
    </BattleProvider>
  );
}
