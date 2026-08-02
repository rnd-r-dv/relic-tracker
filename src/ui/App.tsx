import { useState } from 'react';
import { BattleProvider, useBattle } from './state/BattleProvider';
import { BattleScreen } from './screens/BattleScreen';
import { SetupScreen } from './screens/SetupScreen';
import { LogScreen } from './screens/LogScreen';
import { SavesScreen } from './screens/SavesScreen';
import './screens/Nav.css';

type View = 'battle' | 'log' | 'saves';

function Shell() {
  const { state } = useBattle();
  const [view, setView] = useState<View>('battle');

  if (!state) return <SetupScreen onStarted={() => setView('battle')} />;

  return (
    <>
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
