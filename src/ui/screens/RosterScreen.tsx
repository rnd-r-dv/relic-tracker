import { useState } from 'react';
import { useRoster } from '../state/RosterProvider';
import { Vine } from '../components/Vine';
import type { CharacterDef } from '../../domain/types';
import { parseRosterFile, rosterFilename, serializeRoster } from '../../data/roster/transfer';
import { exportRosterFile, importRosterFile } from '../../data/roster/fileIO';

const blankCharacter = (id: string): CharacterDef => ({
  id, name: 'New character', role: 'Unassigned',
  maxHp: 100, ultMax: 100, ultStart: 0, accentColor: '#c9a227',
  passiveText: '', deploymentText: null,
  abilities: [{
    id: 'basic', name: 'Basic attack', kind: 'm1', damage: 10, cooldown: 0,
    description: 'Deals 10 damage.', unblockablePct: 0, undodgablePct: 0, appliesEffects: [],
  }],
});

export function RosterScreen(
  { onEditCharacter, onShowEffects }: { onEditCharacter(id: string): void; onShowEffects(): void },
) {
  const { roster, loading, saveCharacter, deleteCharacter, replaceRoster, newCharacterId } = useRoster();
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (loading) return <div className="screen"><p className="screen__subtitle">Loading roster…</p></div>;

  const create = async () => {
    const id = newCharacterId('New character');
    const errors = await saveCharacter(blankCharacter(id));
    if (errors.length > 0) { setMessage(errors[0]!); return; }
    onEditCharacter(id);
  };

  const remove = async (id: string) => {
    setConfirmingDelete(null);
    const errors = await deleteCharacter(id);
    if (errors.length > 0) setMessage(errors[0]!);
  };

  const doExport = async () => {
    setMessage(null);
    try {
      await exportRosterFile(rosterFilename(), serializeRoster(roster));
    } catch {
      setMessage('Could not write the file.');
    }
  };

  const doImport = async () => {
    setMessage(null);
    let text: string | null;
    try {
      text = await importRosterFile();
    } catch {
      setMessage('Could not read the file.');
      return;
    }
    // Cancelling is not an error and must stay silent.
    if (text === null) return;

    const parsed = parseRosterFile(text);
    if (!parsed.ok) { setMessage(parsed.error); return; }

    const errors = await replaceRoster(parsed.roster);
    if (errors.length > 0) setMessage(errors[0]!);
  };

  return (
    <div className="screen">
      <Vine corner="tl" />
      <h1 className="screen__title">Roster</h1>
      <p className="screen__subtitle">The cards this game is played with</p>

      {message && <p className="banner__detail" role="alert">{message}</p>}

      <p className="section-label">Characters</p>
      {roster.characters.map((c) => (
        <div key={c.id} className="sheet__add">
          {/*
            The explicit label matters: without it this button's accessible
            name is "█ Monkey — 120 HP", which a /Monkey/ query matches
            alongside "Delete Monkey".
          */}
          <button
            type="button" aria-label={`Edit ${c.name}`}
            style={{ flex: 1, textAlign: 'left' }}
            onClick={() => onEditCharacter(c.id)}
          >
            <span aria-hidden="true" style={{ color: c.accentColor }}>█ </span>
            {c.name} — {c.maxHp} HP
          </button>
          {confirmingDelete === c.id ? (
            <>
              <button type="button" onClick={() => void remove(c.id)}>Confirm delete {c.name}</button>
              <button type="button" onClick={() => setConfirmingDelete(null)}>Cancel</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmingDelete(c.id)}>Delete {c.name}</button>
          )}
        </div>
      ))}

      <div className="battle__history">
        <button type="button" onClick={() => void create()}>New character</button>
        <button type="button" onClick={onShowEffects}>Effects</button>
      </div>

      <p className="section-label">Transfer</p>
      <p className="screen__subtitle">
        Export writes every character and effect to one file. Importing replaces
        the whole roster — saved battles keep the cards they were played with.
      </p>
      <div className="battle__history">
        <button type="button" onClick={() => void doExport()}>Export</button>
        <button type="button" onClick={() => void doImport()}>Import</button>
      </div>
    </div>
  );
}
