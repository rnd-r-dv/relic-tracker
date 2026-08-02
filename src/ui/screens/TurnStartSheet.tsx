import { useMemo, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { proposeTurnStart } from '../../domain/turnStart';
import { nextTurn } from '../../domain/turnOrder';
import './DetailSheet.css';

export function TurnStartSheet({ onDone }: { onDone: () => void }) {
  const { state, registry, dispatch } = useBattle();

  const upNextId = state ? nextTurn(state.combatants, state.activeId).id : null;
  const steps = useMemo(
    () => (state && upNextId ? proposeTurnStart(state, upNextId, registry) : []),
    [state, upNextId, registry],
  );
  const [skipped, setSkipped] = useState<Set<number>>(new Set());

  if (!state) return null;

  const upNextName = upNextId
    ? registry.character(state.combatants.find((c) => c.id === upNextId)!.characterId).name
    : '—';

  const toggle = (index: number) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });

  const confirm = () => {
    dispatch({ type: 'endTurn', steps: steps.filter((_, i) => !skipped.has(i)) });
    onDone();
  };

  return (
    <aside className="sheet" role="dialog" aria-label={`${upNextName}'s turn begins`}>
      <div className="sheet__grip" />
      <div className="sheet__crest">
        <h2 className="sheet__name">{upNextName}</h2>
        <p className="sheet__role">Turn begins — confirm what resolves</p>
      </div>

      {steps.length === 0 ? (
        <p className="sheet__passive">Nothing to resolve.</p>
      ) : (
        <ul className="sheet__steps">
          {steps.map((step, index) => (
            <li key={`${step.kind}-${index}`} className="sheet__ability">
              <label className="sheet__ability-top">
                <input
                  type="checkbox"
                  checked={!skipped.has(index)}
                  onChange={() => toggle(index)}
                />
                {step.label}
              </label>
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="sheet__close" onClick={confirm}>Begin turn</button>
      <button type="button" className="sheet__close" onClick={onDone}>Cancel</button>
    </aside>
  );
}
