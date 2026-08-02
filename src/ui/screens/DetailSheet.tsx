import { useEffect, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { StatBar } from '../components/StatBar';
import { EffectChip } from '../components/EffectChip';
import { CHARGE_RULES } from '../../domain/charge';
import type { ActiveEffect, Combatant } from '../../domain/types';
import './DetailSheet.css';

/** `<option>` value standing for "attribute this to nobody". */
const UNATTRIBUTED = '';

export function DetailSheet({ combatantId, onClose }: { combatantId: string; onClose: () => void }) {
  const { state, registry, dispatch } = useBattle();
  // Invariant: the registry always ships with a non-empty built-in effect
  // list (BUILTIN_EFFECTS), so registry.effects[0] is never undefined in
  // practice. The `!` documents that assumption rather than silently
  // producing `undefined` as the initial select value if it were ever wrong.
  const [pendingEffect, setPendingEffect] = useState(registry.effects[0]!.id);
  // `null` means "the player has not picked a source on this sheet yet", so
  // the default below can keep tracking whoever is currently active. Once
  // they do pick — including picking "unattributed" — the choice sticks
  // across taps, so nobody re-picks the attacker for every −5.
  const [chosenSource, setChosenSource] = useState<string | null>(null);
  const [amount, setAmount] = useState('');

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

  // Who is credited with this damage or healing. Charge for damage *dealt*
  // and for healing is granted to this unit, so without it the victim
  // accrues charge and the attacker never does. Attribution stays optional
  // — this is a manual tracker and the player may not care on a given tap.
  //
  // The target is never offered as its own source: `applyDamage` already
  // grants the target its damage-taken charge, so crediting it again would
  // double-pay. (The reducer guards this too — see `sourceId !== id` there
  // — because actions are persisted and replayed forever.)
  const sourceOptions = state!.combatants.filter((c) => c.id !== combatantId);
  const labelFor = (c: Combatant) => {
    const name = registry.character(c.characterId).name;
    const ambiguous = sourceOptions.some(
      (other) => other.id !== c.id && registry.character(other.characterId).name === name,
    );
    return ambiguous ? `${name} · ${c.team === 'player' ? 'band' : 'foes'} ${c.slot}` : name;
  };

  // Defaults to the active combatant — in normal play the unit taking the
  // action is the one acting — but never to the target itself, which falls
  // back to unattributed. A stale pick (the sheet is reused when the player
  // taps a different plate) also falls back rather than silently crediting
  // someone who is no longer a valid source.
  const defaultSource = state!.activeId === combatantId ? UNATTRIBUTED : state!.activeId;
  const sourceValue = chosenSource !== null
    && (chosenSource === UNATTRIBUTED || sourceOptions.some((c) => c.id === chosenSource))
    ? chosenSource
    : defaultSource;
  const sourceId = sourceValue === UNATTRIBUTED ? null : sourceValue;

  const hit = (delta: number) =>
    dispatch(delta < 0
      ? { type: 'damage', combatantId, amount: -delta, sourceId }
      : { type: 'heal', combatantId, amount: delta, healerId: sourceId });

  // Direct entry, so a 100-damage ult is one action (one log entry, one undo
  // step) rather than twenty taps of −5. Anything that isn't a positive
  // whole number is refused outright rather than dispatched as a no-op.
  const applyExact = (sign: 1 | -1) => {
    const parsed = Number(amount.trim());
    if (amount.trim() === '' || !Number.isInteger(parsed) || parsed <= 0) return;
    hit(sign * parsed);
  };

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
        <button type="button" aria-label="Damage 5" onClick={() => hit(-5)}>−5</button>
        <button type="button" aria-label="Damage 1" onClick={() => hit(-1)}>−1</button>
        <span className="sheet__stepper-value">{combatant.hp}</span>
        <button type="button" aria-label="Heal 1" onClick={() => hit(1)}>+1</button>
        <button type="button" aria-label="Heal 5" onClick={() => hit(5)}>+5</button>
      </div>

      <div className="sheet__stat">
        <label htmlFor="damage-amount">Exact amount</label>
        <span>one action, not twenty taps</span>
      </div>
      <div className="sheet__entry">
        <input
          id="damage-amount"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={amount}
          placeholder="0"
          onChange={(e) => setAmount(e.target.value)}
        />
        <button type="button" onClick={() => applyExact(-1)}>Damage</button>
        <button type="button" onClick={() => applyExact(1)}>Heal</button>
      </div>

      <label className="sheet__stat" htmlFor="damage-source">Dealt by / healed by</label>
      <select
        id="damage-source"
        className="sheet__source"
        value={sourceValue}
        onChange={(e) => setChosenSource(e.target.value)}
      >
        <option value={UNATTRIBUTED}>Unattributed</option>
        {sourceOptions.map((c) => (
          <option key={c.id} value={c.id}>{labelFor(c)}</option>
        ))}
      </select>

      {!combatant.alive && (
        <button
          type="button"
          className="sheet__revive"
          onClick={() => {
            dispatch({ type: 'setAlive', combatantId, alive: true, hp: 1 });
            // The spec lists "+25 reviving" alongside "+10 healing" among
            // the charge the *acting* unit earns, and `setAlive` grants
            // nothing by design — the plan parked this grant on the UI. So
            // the reviver named in the attribution selector gets it, and
            // nobody does when the revive is unattributed.
            if (sourceId) {
              dispatch({ type: 'addCharge', combatantId: sourceId, amount: CHARGE_RULES.revive });
            }
          }}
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
