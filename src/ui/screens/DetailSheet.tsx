import { useEffect, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { StatBar } from '../components/StatBar';
import { EffectChip } from '../components/EffectChip';
import type { ActiveEffect } from '../../domain/types';
import './DetailSheet.css';

export function DetailSheet({ combatantId, onClose }: { combatantId: string; onClose: () => void }) {
  const { state, registry, dispatch } = useBattle();
  // Invariant: the registry always ships with a non-empty built-in effect
  // list (BUILTIN_EFFECTS), so registry.effects[0] is never undefined in
  // practice. The `!` documents that assumption rather than silently
  // producing `undefined` as the initial select value if it were ever wrong.
  const [pendingEffect, setPendingEffect] = useState(registry.effects[0]!.id);

  // Dismissable by keyboard from anywhere in the sheet, not just by tabbing
  // to the Close button.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const combatant = state?.combatants.find((c) => c.id === combatantId);
  if (!combatant) return null;
  const character = registry.character(combatant.characterId);

  const nudge = (amount: number) =>
    dispatch(amount < 0
      ? { type: 'damage', combatantId, amount: -amount }
      : { type: 'heal', combatantId, amount });

  // Tapping a chip removes one stack. The last stack must go through
  // `removeEffect` (not `setEffectStacks` with 0) so the log reads "loses
  // Marked" rather than "set to Marked ×0". `removeEffect` takes no registry
  // and matches on `casterId` literally, so it must be passed exactly as
  // stored on this ActiveEffect — never the currently active combatant's id,
  // which may have moved on since the effect was applied.
  const decay = (effect: ActiveEffect) => {
    if (effect.stacks <= 1) {
      dispatch({
        type: 'removeEffect',
        combatantId,
        effectId: effect.effectId,
        casterId: effect.casterId,
      });
    } else {
      dispatch({
        type: 'setEffectStacks',
        combatantId,
        effectId: effect.effectId,
        casterId: effect.casterId,
        stacks: effect.stacks - 1,
      });
    }
  };

  return (
    <aside className="sheet" aria-label={`${character.name} detail`}>
      <div className="sheet__grip" />
      <div className="sheet__crest">
        <h2 className="sheet__name">{character.name}</h2>
        <p className="sheet__role">{character.role} · slot {combatant.slot}</p>
      </div>

      <div className="sheet__stat"><span>Vitality</span><span>{combatant.hp} / {combatant.maxHp}</span></div>
      <StatBar kind="hp" value={combatant.hp} max={combatant.maxHp} label="Vitality" />
      <div className="sheet__stepper">
        <button type="button" aria-label="Damage 5" onClick={() => nudge(-5)}>−5</button>
        <button type="button" aria-label="Damage 1" onClick={() => nudge(-1)}>−1</button>
        <span className="sheet__stepper-value">{combatant.hp}</span>
        <button type="button" aria-label="Heal 1" onClick={() => nudge(1)}>+1</button>
        <button type="button" aria-label="Heal 5" onClick={() => nudge(5)}>+5</button>
      </div>

      {!combatant.alive && (
        <button
          type="button"
          className="sheet__revive"
          onClick={() => dispatch({ type: 'setAlive', combatantId, alive: true, hp: 1 })}
        >
          Revive
        </button>
      )}

      <div className="sheet__stat">
        <span>Relic charge</span>
        <span>{combatant.ultCharge} / {combatant.ultMax}</span>
      </div>
      <StatBar kind="charge" value={combatant.ultCharge} max={combatant.ultMax} label="Relic charge" />

      <div className="sheet__stat"><span>Marks &amp; boons</span><span>tap a chip to remove one stack</span></div>
      <div className="chip-row">
        {combatant.effects.map((e) => (
          <EffectChip
            key={`${e.effectId}-${e.casterId ?? 'none'}`}
            def={registry.effect(e.effectId)}
            stacks={e.stacks}
            onClick={() => decay(e)}
          />
        ))}
      </div>

      <div className="sheet__add">
        <label className="sheet__stat" htmlFor="add-effect">Add effect</label>
        <select id="add-effect" value={pendingEffect} onChange={(e) => setPendingEffect(e.target.value)}>
          {registry.effects.map((def) => (
            <option key={def.id} value={def.id}>{def.name}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => dispatch({
            type: 'addEffect', combatantId, effectId: pendingEffect, stacks: 1, casterId: state!.activeId,
          })}
        >
          Add
        </button>
      </div>

      <div className="sheet__stat"><span>Actions</span><span /></div>
      {character.abilities.map((ability) => {
        const cooling = combatant.cooldowns[ability.id] ?? 0;
        const text = ability.cooldown > 0
          ? `${ability.description} Cooldown ${ability.cooldown}.`
          : ability.description;
        return (
          <div key={ability.id} className={`sheet__ability${ability.kind === 'ult' ? ' sheet__ability--ult' : ''}`}>
            <div className="sheet__ability-top">
              <span>{ability.name}</span>
              <span>{cooling > 0 ? `ready in ${cooling}` : ability.damage !== null ? `${ability.damage} dmg` : '—'}</span>
            </div>
            <p className="sheet__ability-text">{text}</p>
          </div>
        );
      })}

      <p className="sheet__passive">Passive · {character.passiveText}</p>
      {character.deploymentText && <p className="sheet__passive">Deployment · {character.deploymentText}</p>}

      <button type="button" className="sheet__close" onClick={onClose}>Close</button>
    </aside>
  );
}
