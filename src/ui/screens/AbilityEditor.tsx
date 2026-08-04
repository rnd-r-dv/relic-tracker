import type { AbilityDef, AbilityKind, EffectDef, EffectTarget } from '../../domain/types';

const TARGETS: { value: EffectTarget; label: string }[] = [
  { value: 'self', label: 'the caster' },
  { value: 'target', label: 'the target' },
  { value: 'allEnemies', label: 'all enemies' },
  { value: 'allAllies', label: 'all allies' },
];

/** Blank means "no damage", which is not the same as 0 damage. */
const parseDamage = (raw: string): number | null => (raw.trim() === '' ? null : Number(raw));

export function AbilityEditor({ ability, effects, onChange, onClose }: {
  ability: AbilityDef;
  effects: EffectDef[];
  onChange(next: AbilityDef): void;
  onClose(): void;
}) {
  const set = (patch: Partial<AbilityDef>) => onChange({ ...ability, ...patch });

  const changeKind = (kind: AbilityKind) =>
    // A basic attack and an ultimate cannot carry a cooldown, so switching to
    // one clears it rather than leaving an invalid value behind for the save
    // to reject.
    set({ kind, cooldown: kind === 'ability' ? ability.cooldown : 0 });

  return (
    <div className="sheet">
      <h2 className="sheet__title">{ability.name}</h2>

      <label className="sheet__stat" htmlFor="ability-name">Name</label>
      <input id="ability-name" value={ability.name} onChange={(e) => set({ name: e.target.value })} />

      <label className="sheet__stat" htmlFor="ability-kind">Kind</label>
      <select id="ability-kind" value={ability.kind} onChange={(e) => changeKind(e.target.value as AbilityKind)}>
        <option value="m1">Basic attack</option>
        <option value="ability">Ability</option>
        <option value="ult">Ultimate</option>
      </select>

      <label className="sheet__stat" htmlFor="ability-damage">Damage</label>
      <input
        id="ability-damage" type="number" inputMode="numeric"
        value={ability.damage ?? ''}
        onChange={(e) => set({ damage: parseDamage(e.target.value) })}
      />

      {ability.kind === 'ability' && (
        <>
          <label className="sheet__stat" htmlFor="ability-cooldown">Cooldown</label>
          <input
            id="ability-cooldown" type="number" inputMode="numeric"
            value={ability.cooldown}
            onChange={(e) => set({ cooldown: Number(e.target.value) })}
          />
        </>
      )}

      <label className="sheet__stat" htmlFor="ability-unblockable">Unblockable %</label>
      <input
        id="ability-unblockable" type="number" inputMode="numeric"
        value={ability.unblockablePct}
        onChange={(e) => set({ unblockablePct: Number(e.target.value) })}
      />

      <label className="sheet__stat" htmlFor="ability-undodgable">Undodgable %</label>
      <input
        id="ability-undodgable" type="number" inputMode="numeric"
        value={ability.undodgablePct}
        onChange={(e) => set({ undodgablePct: Number(e.target.value) })}
      />

      <label className="sheet__stat" htmlFor="ability-description">Description</label>
      <textarea
        id="ability-description" rows={3}
        value={ability.description}
        onChange={(e) => set({ description: e.target.value })}
      />

      <p className="section-label">Applies</p>
      {effects.length === 0 && <p className="screen__subtitle">No effects defined yet.</p>}

      {ability.appliesEffects.map((applied, index) => {
        const def = effects.find((e) => e.id === applied.effectId);
        const patchAt = (patch: Partial<typeof applied>) =>
          set({ appliesEffects: ability.appliesEffects.map((a, i) => (i === index ? { ...a, ...patch } : a)) });

        return (
          <div key={`${applied.effectId}-${index}`} className="sheet__add">
            <select
              aria-label={`Effect ${index + 1}`}
              value={applied.effectId}
              onChange={(e) => patchAt({ effectId: e.target.value })}
            >
              {effects.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input
              type="number" inputMode="numeric" aria-label={`${def?.name ?? 'Effect'} stacks`}
              value={applied.stacks}
              onChange={(e) => patchAt({ stacks: Number(e.target.value) })}
            />
            <select
              aria-label={`${def?.name ?? 'Effect'} target`}
              value={applied.target}
              onChange={(e) => patchAt({ target: e.target.value as EffectTarget })}
            >
              {TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <button
              type="button"
              onClick={() => set({ appliesEffects: ability.appliesEffects.filter((_, i) => i !== index) })}
            >
              Remove {def?.name ?? 'effect'}
            </button>
          </div>
        );
      })}

      {effects.length > 0 && (
        <button
          type="button"
          onClick={() => set({
            appliesEffects: [...ability.appliesEffects,
              { effectId: effects[0]!.id, stacks: 1, target: 'target' }],
          })}
        >
          Add effect
        </button>
      )}

      <button type="button" className="battle__end-turn" onClick={onClose}>Done</button>
    </div>
  );
}
