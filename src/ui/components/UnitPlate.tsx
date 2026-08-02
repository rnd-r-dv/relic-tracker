import type { CSSProperties } from 'react';
import type { Combatant } from '../../domain/types';
import { useBattle } from '../state/BattleProvider';
import { isUltReady } from '../../domain/charge';
import { StatBar } from './StatBar';
import { EffectChip } from './EffectChip';
import { Vine } from './Vine';
import './UnitPlate.css';

export function UnitPlate({
  combatant, active, showActions, onSelect,
}: {
  combatant: Combatant;
  active: boolean;
  showActions: boolean;
  onSelect: (id: string) => void;
}) {
  const { registry, dispatch } = useBattle();
  const character = registry.character(combatant.characterId);

  const classes = [
    'plate',
    active ? 'plate--active' : 'plate--dim',
    combatant.alive ? '' : 'plate--dead',
  ].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      role="group"
      aria-label={`${character.name}, ${combatant.hp} of ${combatant.maxHp} HP`}
      style={{ '--accent': character.accentColor } as CSSProperties}
    >
      <button type="button" className="plate__open" onClick={() => onSelect(combatant.id)}>
        <span className="plate__top">
          <span className="plate__name">{active ? '◆ ' : ''}{character.name}</span>
          <span className="plate__hp">{combatant.hp} / {combatant.maxHp}</span>
        </span>
        <span className="plate__role">{character.role} · slot {combatant.slot}</span>
      </button>

      <StatBar kind="hp" value={combatant.hp} max={combatant.maxHp} label={`${character.name} vitality`} />
      <StatBar kind="charge" value={combatant.ultCharge} max={combatant.ultMax} label={`${character.name} charge`} />

      <div className="chip-row">
        {combatant.effects.map((e) => (
          <EffectChip
            key={`${e.effectId}-${e.casterId ?? 'none'}`}
            def={registry.effect(e.effectId)}
            stacks={e.stacks}
          />
        ))}
      </div>

      {showActions && (
        <div className="plate__actions">
          {character.abilities.map((ability) => {
            const cooling = (combatant.cooldowns[ability.id] ?? 0) > 0;
            const ult = ability.kind === 'ult';
            const disabled = cooling || (ult && !isUltReady(combatant));
            const suffix = cooling
              ? ` · ready in ${combatant.cooldowns[ability.id]}`
              : ability.damage !== null ? ` · ${ability.damage}` : '';

            return (
              <button
                key={ability.id}
                type="button"
                className={`plate__action${ult ? ' plate__action--ult' : ''}`}
                disabled={disabled}
                onClick={() => dispatch({ type: 'useAbility', combatantId: combatant.id, abilityId: ability.id })}
              >
                {ability.name}{suffix}
              </button>
            );
          })}
        </div>
      )}

      {!combatant.alive && (
        <>
          <Vine corner="tl" />
          <Vine corner="br" />
        </>
      )}
    </div>
  );
}
