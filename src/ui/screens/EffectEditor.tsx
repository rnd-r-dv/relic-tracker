import { useState } from 'react';
import { useRoster } from '../state/RosterProvider';
import type { EffectDef, EffectKind } from '../../domain/types';

const blankEffect = (id: string): EffectDef => ({
  id, name: 'New effect', kind: 'buff', perStackText: '',
  maxStacks: null, dispellable: true, decaysOnTurnStart: true,
  casterScoped: false, removedWhenCasterDies: false,
});

const FLAGS: { key: keyof EffectDef; label: string }[] = [
  { key: 'dispellable', label: 'Can be dispelled' },
  { key: 'decaysOnTurnStart', label: 'Decays at turn start' },
  { key: 'casterScoped', label: 'Tracked per caster' },
  { key: 'removedWhenCasterDies', label: 'Removed when the caster dies' },
];

export function EffectEditor({ onClose }: { onClose(): void }) {
  const { roster, loading, saveEffect, deleteEffect, newEffectId } = useRoster();
  const [draft, setDraft] = useState<EffectDef | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

  if (loading) return <div className="screen"><p className="screen__subtitle">Loading…</p></div>;

  if (draft) {
    const set = (patch: Partial<EffectDef>) => setDraft({ ...draft, ...patch });
    const save = async () => {
      const result = await saveEffect(draft);
      setErrors(result);
      if (result.length === 0) setDraft(null);
    };

    return (
      <div className="screen">
        <div className="battle__history">
          <button type="button" onClick={() => { setDraft(null); setErrors([]); }}>Back</button>
          <button type="button" onClick={() => void save()}>Save</button>
        </div>

        {errors.length > 0 && (
          <div role="alert">{errors.map((e) => <p key={e} className="banner__detail">{e}</p>)}</div>
        )}

        <label className="sheet__stat" htmlFor="e-name">Name</label>
        <input id="e-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} />

        <label className="sheet__stat" htmlFor="e-kind">Kind</label>
        <select id="e-kind" value={draft.kind} onChange={(e) => set({ kind: e.target.value as EffectKind })}>
          <option value="buff">Buff</option>
          <option value="debuff">Debuff</option>
        </select>

        <label className="sheet__stat" htmlFor="e-text">Per stack</label>
        <textarea id="e-text" rows={2} value={draft.perStackText}
          onChange={(e) => set({ perStackText: e.target.value })} />

        <label className="sheet__stat" htmlFor="e-max">Max stacks (blank for unlimited)</label>
        <input id="e-max" type="number" inputMode="numeric" value={draft.maxStacks ?? ''}
          onChange={(e) => set({ maxStacks: e.target.value.trim() === '' ? null : Number(e.target.value) })} />

        {FLAGS.map((flag) => (
          <div key={flag.key} className="sheet__add">
            <input
              id={`e-${flag.key}`} type="checkbox"
              checked={draft[flag.key] as boolean}
              onChange={(e) => set({ [flag.key]: e.target.checked } as Partial<EffectDef>)}
            />
            <label className="sheet__stat" htmlFor={`e-${flag.key}`}>{flag.label}</label>
          </div>
        ))}
      </div>
    );
  }

  const remove = async (id: string) => {
    setConfirmingDelete(null);
    setErrors(await deleteEffect(id));
  };

  return (
    <div className="screen">
      <div className="battle__history">
        <button type="button" onClick={onClose}>Back to roster</button>
      </div>
      <h1 className="screen__title">Effects</h1>

      {errors.length > 0 && (
        <div role="alert">{errors.map((e) => <p key={e} className="banner__detail">{e}</p>)}</div>
      )}

      {roster.effects.map((effect) => (
        <div key={effect.id} className="sheet__add">
          <button
            type="button" aria-label={`Edit ${effect.name}`}
            style={{ flex: 1, textAlign: 'left' }}
            onClick={() => { setErrors([]); setDraft(effect); }}
          >
            {effect.name} — {effect.kind}
          </button>
          {confirmingDelete === effect.id ? (
            <>
              <button type="button" onClick={() => void remove(effect.id)}>Confirm delete {effect.name}</button>
              <button type="button" onClick={() => setConfirmingDelete(null)}>Cancel</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmingDelete(effect.id)}>Delete {effect.name}</button>
          )}
        </div>
      ))}

      <button type="button" onClick={() => { setErrors([]); setDraft(blankEffect(newEffectId('New effect'))); }}>
        New effect
      </button>
    </div>
  );
}
