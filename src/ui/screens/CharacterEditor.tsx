import { useEffect, useState } from 'react';
import { useRoster } from '../state/RosterProvider';
import { AbilityEditor } from './AbilityEditor';
import type { AbilityDef, CharacterDef } from '../../domain/types';

const KIND_LABEL: Record<AbilityDef['kind'], string> = { m1: 'M1', ability: 'A', ult: 'ULT' };

const blankAbility = (taken: string[]): AbilityDef => {
  let id = 'ability';
  for (let n = 2; taken.includes(id); n += 1) id = `ability-${n}`;
  return {
    id, name: 'New ability', kind: 'ability', damage: null, cooldown: 1,
    description: '', unblockablePct: 0, undodgablePct: 0, appliesEffects: [],
  };
};

export function CharacterEditor({ characterId, onClose }: { characterId: string; onClose(): void }) {
  const { roster, loading, saveCharacter } = useRoster();
  const original = roster.characters.find((c) => c.id === characterId);

  // A working copy: nothing reaches storage until Save, so a half-typed
  // number is never persisted and never fails validation mid-keystroke.
  const [draft, setDraft] = useState<CharacterDef | null>(original ?? null);
  const [errors, setErrors] = useState<string[]>([]);
  const [editingAbility, setEditingAbility] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  // The roster loads asynchronously: a fresh mount may render before it has
  // arrived. Seed the draft the moment the character appears.
  useEffect(() => {
    if (!draft && original) setDraft(original);
  }, [draft, original]);

  // The roster loads asynchronously: a fresh mount may render before it has
  // arrived. Once it has, seed the draft from the character. If the character
  // is genuinely absent (deleted while this editor was open), the guard below
  // shows the "no longer in the roster" screen instead.
  if (!original && !loading && !draft) {
    return (
      <div className="screen">
        <p className="screen__subtitle">That character is no longer in the roster.</p>
        <button type="button" onClick={onClose}>Back</button>
      </div>
    );
  }
  if (!original || !draft) {
    return <div className="screen"><p className="screen__subtitle">Loading…</p></div>;
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(original);
  const set = (patch: Partial<CharacterDef>) => setDraft({ ...draft, ...patch });

  const save = async () => {
    const result = await saveCharacter(draft);
    setErrors(result);
    if (result.length === 0) onClose();
  };

  const back = () => {
    if (dirty) { setConfirmingDiscard(true); return; }
    onClose();
  };

  const ability = draft.abilities.find((a) => a.id === editingAbility) ?? null;
  if (ability) {
    return (
      <AbilityEditor
        ability={ability}
        effects={roster.effects}
        onChange={(next) => set({
          abilities: draft.abilities.map((a) => (a.id === ability.id ? next : a)),
        })}
        onClose={() => setEditingAbility(null)}
      />
    );
  }

  return (
    <div className="screen">
      <div className="battle__history">
        <button type="button" onClick={back}>Back</button>
        <button type="button" onClick={() => void save()}>Save</button>
      </div>

      {confirmingDiscard && (
        <div className="battle__history">
          <button type="button" onClick={onClose}>Discard changes</button>
          <button type="button" onClick={() => setConfirmingDiscard(false)}>Keep editing</button>
        </div>
      )}

      {errors.length > 0 && (
        <div role="alert">{errors.map((e) => <p key={e} className="banner__detail">{e}</p>)}</div>
      )}

      <label className="sheet__stat" htmlFor="c-name">Name</label>
      <input id="c-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} />

      <label className="sheet__stat" htmlFor="c-role">Role</label>
      <input id="c-role" value={draft.role} onChange={(e) => set({ role: e.target.value })} />

      <label className="sheet__stat" htmlFor="c-hp">Max HP</label>
      <input id="c-hp" type="number" inputMode="numeric" value={draft.maxHp}
        onChange={(e) => set({ maxHp: Number(e.target.value) })} />

      <label className="sheet__stat" htmlFor="c-ultmax">Ultimate cost</label>
      <input id="c-ultmax" type="number" inputMode="numeric" value={draft.ultMax}
        onChange={(e) => set({ ultMax: Number(e.target.value) })} />

      <label className="sheet__stat" htmlFor="c-ultstart">Starting charge</label>
      <input id="c-ultstart" type="number" inputMode="numeric" value={draft.ultStart}
        onChange={(e) => set({ ultStart: Number(e.target.value) })} />

      <label className="sheet__stat" htmlFor="c-color">Colour</label>
      <input id="c-color" value={draft.accentColor}
        onChange={(e) => set({ accentColor: e.target.value })} />

      <label className="sheet__stat" htmlFor="c-passive">Passive</label>
      <textarea id="c-passive" rows={3} value={draft.passiveText}
        onChange={(e) => set({ passiveText: e.target.value })} />

      <label className="sheet__stat" htmlFor="c-deployment">Deployment</label>
      <textarea id="c-deployment" rows={2} value={draft.deploymentText ?? ''}
        onChange={(e) => set({ deploymentText: e.target.value.trim() === '' ? null : e.target.value })} />
      <p className="screen__subtitle">
        Filling this in gives the character ±10% max HP at battle start — more
        when deployed alone, less when deployed with allies. Leave it empty for
        no deployment rule.
      </p>

      <p className="section-label">Abilities</p>
      {draft.abilities.map((a) => (
        <div key={a.id} className="sheet__add">
          {/* Labelled for the same reason as the roster rows: "Edit X" and
              "Remove X" must not both match one query. */}
          <button
            type="button" aria-label={`Edit ${a.name}`}
            style={{ flex: 1, textAlign: 'left' }}
            onClick={() => setEditingAbility(a.id)}
          >
            {KIND_LABEL[a.kind]} {a.name} {a.damage === null ? '' : `— ${a.damage}`}
          </button>
          <button type="button"
            onClick={() => set({ abilities: draft.abilities.filter((x) => x.id !== a.id) })}>
            Remove {a.name}
          </button>
        </div>
      ))}
      <button type="button"
        onClick={() => set({ abilities: [...draft.abilities, blankAbility(draft.abilities.map((a) => a.id))] })}>
        Add ability
      </button>
    </div>
  );
}
