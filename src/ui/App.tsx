import { BattleProvider, useBattle } from './state/BattleProvider';
import { BattleScreen } from './screens/BattleScreen';

function Shell() {
  const { state } = useBattle();
  if (!state) return <div className="screen"><p className="screen__subtitle">No battle in progress.</p></div>;
  return <BattleScreen />;
}

export default function App() {
  return (
    <BattleProvider>
      <Shell />
    </BattleProvider>
  );
}
