import { useEffect, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { proposeTurnStart, type TurnStartStep } from '../../domain/turnStart';
import { nextTurn } from '../../domain/turnOrder';
import './DetailSheet.css';

export function TurnStartSheet({ onDone }: { onDone: () => void }) {
  const { state, registry, dispatch } = useBattle();

  // The proposal (and who it's for) is captured once, the instant the sheet
  // opens, and never recomputed from live `state` afterwards. `skipped` below
  // holds indices into this exact array — if `state` changed while the sheet
  // was open (BattleScreen also disables Undo/Redo for this reason, but this
  // is the load-bearing guard) and `steps` were recomputed from it, a ticked
  // index could silently end up pointing at a different step than the one the
  // player actually ticked. The snapshot the player edits must be the
  // snapshot that gets dispatched.
  const [{ steps, upNextName }] = useState<{ steps: TurnStartStep[]; upNextName: string }>(() => {
    const upNextId = state ? nextTurn(state.combatants, state.activeId).id : null;
    return {
      steps: state && upNextId ? proposeTurnStart(state, upNextId, registry) : [],
      upNextName: upNextId && state
        ? registry.character(state.combatants.find((c) => c.id === upNextId)!.characterId).name
        : '—',
    };
  });
  const [skipped, setSkipped] = useState<Set<number>>(new Set());

  // Dismissable by keyboard from anywhere in the sheet, not just by tabbing
  // to the Cancel button — same convention as DetailSheet.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDone();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onDone]);

  if (!state) return null;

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
