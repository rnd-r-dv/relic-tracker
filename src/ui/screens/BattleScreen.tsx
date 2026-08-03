import { useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { UnitPlate } from '../components/UnitPlate';
import { Vine } from '../components/Vine';
import { DetailSheet } from './DetailSheet';
import { TurnStartSheet } from './TurnStartSheet';
import { nextTurn } from '../../domain/turnOrder';
import type { TeamId } from '../../domain/types';
import { useBackHandler } from '../native/useBackHandler';
import './BattleScreen.css';

export function BattleScreen() {
  const { state, registry, active, undo, redo, canUndo, canRedo } = useBattle();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [endingTurn, setEndingTurn] = useState(false);

  // Android's hardware back button. The turn-start sheet is checked first
  // because it is the more destructive one to lose: it holds an in-progress
  // turn handover with the player's per-step edits.
  useBackHandler(() => {
    if (endingTurn) { setEndingTurn(false); return true; }
    if (selectedId !== null) { setSelectedId(null); return true; }
    return false;
  });

  if (!state || !active) return null;

  const activeName = registry.character(active.characterId).name;
  const upNext = nextTurn(state.combatants, state.activeId).id;
  const upNextName = upNext
    ? registry.character(state.combatants.find((c) => c.id === upNext)!.characterId).name
    : '—';

  const team = (id: TeamId) =>
    state.combatants.filter((c) => c.team === id).sort((a, b) => a.slot - b.slot);

  const plates = (id: TeamId) =>
    team(id).map((c) => (
      <UnitPlate
        key={c.id}
        combatant={c}
        active={c.id === state.activeId}
        showActions={c.id === state.activeId}
        onSelect={setSelectedId}
      />
    ));

  // A sheet (detail or turn-start) is a sibling of `.screen`, not nested
  // inside it, so a wide viewport can lay the two out as separate grid
  // tracks — the overview reflows into the remaining space instead of the
  // sheet floating on top of it. The `--panel` modifier only reserves that
  // second track while a sheet is actually open, so the overview still gets
  // the full width the rest of the time.
  const panelOpen = selectedId !== null || endingTurn;

  return (
    <div className={`battle-layout${panelOpen ? ' battle-layout--panel' : ''}`}>
      <div className="screen">
        <Vine corner="tl" />
        <h1 className="screen__title">Round {state.round}</h1>
        <p className="screen__subtitle">{activeName} moves</p>
        <div className="round-flourish" aria-hidden="true">
          <Vine corner="tl" />
          <span className="round-flourish__seal" />
          <Vine corner="br" />
        </div>

        <p className="section-label">Adversaries</p>
        {plates('enemy')}

        <p className="section-label">Your band</p>
        {plates('player')}

        <button
          type="button"
          className="battle__end-turn"
          onClick={() => setEndingTurn(true)}
        >
          End turn ▸ {upNextName}
        </button>

        <div className="battle__history">
          {/* Disabled while the turn-start sheet is open: it's editing a
              frozen snapshot of the proposal, and stepping the session's
              history sideways underneath that snapshot must not be offered
              mid-handover. */}
          <button type="button" onClick={undo} disabled={!canUndo || endingTurn}>Undo</button>
          <button type="button" onClick={redo} disabled={!canRedo || endingTurn}>Redo</button>
        </div>
      </div>

      {selectedId && <DetailSheet combatantId={selectedId} onClose={() => setSelectedId(null)} />}
      {endingTurn && <TurnStartSheet onDone={() => setEndingTurn(false)} />}
    </div>
  );
}
