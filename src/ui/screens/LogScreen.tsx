import { useBattle } from '../state/BattleProvider';

export function LogScreen() {
  const { log } = useBattle();

  return (
    <div className="screen">
      <h1 className="screen__title">Battle log</h1>
      <p className="screen__subtitle">Newest first</p>
      {log.length === 0 ? (
        <p className="sheet__passive">No entries yet.</p>
      ) : (
        <ol className="log">
          {[...log].reverse().map((entry) => (
            <li key={entry.index} className="sheet__ability">
              <div className="sheet__ability-top">
                <span>{entry.text}</span>
                <span>Round {entry.round}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
