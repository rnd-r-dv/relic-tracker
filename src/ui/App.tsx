import { useState } from 'react';
import { BattleProvider, useBattle } from './state/BattleProvider';
import { BattleScreen } from './screens/BattleScreen';
import { SetupScreen } from './screens/SetupScreen';
import { LogScreen } from './screens/LogScreen';
import { SavesScreen } from './screens/SavesScreen';
import './screens/Nav.css';

type View = 'battle' | 'log' | 'saves';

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
  const { state } = useBattle();
  const [view, setView] = useState<View>('battle');

  if (!state) {
    return (
      <>
        <StorageBanner />
        <SetupScreen onStarted={() => setView('battle')} />
      </>
    );
  }

  return (
    <>
      <StorageBanner />
      <nav className="nav">
        {(['battle', 'log', 'saves'] as View[]).map((target) => (
          <button
            key={target}
            type="button"
            aria-current={view === target ? 'page' : undefined}
            onClick={() => setView(target)}
          >
            {target === 'battle' ? 'Battle' : target === 'log' ? 'Log' : 'Saves'}
          </button>
        ))}
      </nav>

      {view === 'battle' && <BattleScreen />}
      {view === 'log' && <LogScreen />}
      {view === 'saves' && <SavesScreen onOpened={() => setView('battle')} />}
    </>
  );
}

export default function App() {
  return (
    <BattleProvider>
      <Shell />
    </BattleProvider>
  );
}
