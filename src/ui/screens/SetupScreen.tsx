import { useEffect, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { Vine } from '../components/Vine';
import { loadRoster } from '../../data/roster/store';
import type { RosterData } from '../../domain/roster';
import type { TeamId } from '../../domain/types';
import type { CombatantPick } from '../../domain/setup';

const DEFAULTS: Record<TeamId, string[]> = {
  player: ['monkey', 'tek-sniper'],
  enemy: ['void-reaper', 'ember-dragon'],
};

const TEAM_LABEL: Record<TeamId, string> = { player: 'Your band', enemy: 'Adversaries' };

export function SetupScreen({ onStarted }: { onStarted: () => void }) {
  const { startBattle } = useBattle();
  const [name, setName] = useState('Skirmish');
  const [roster, setRoster] = useState<Record<TeamId, string[]>>(DEFAULTS);
  const [defs, setDefs] = useState<RosterData | null>(null);

  useEffect(() => {
    let alive = true;
    void loadRoster().then((loaded) => { if (alive) setDefs(loaded); });
    return () => { alive = false; };
  }, []);

  const resize = (team: TeamId, delta: number) =>
    setRoster((current) => {
      const next = [...current[team]];
      if (delta > 0 && next.length < 3 && defs) next.push(defs.characters[next.length % defs.characters.length]!.id);
      if (delta < 0 && next.length > 1) next.pop();
      return { ...current, [team]: next };
    });

  const choose = (team: TeamId, index: number, characterId: string) =>
    setRoster((current) => ({
      ...current,
      [team]: current[team].map((existing, i) => (i === index ? characterId : existing)),
    }));

  const begin = () => {
    const picks: CombatantPick[] = (['player', 'enemy'] as TeamId[]).flatMap((team) =>
      roster[team].map((characterId, index) => ({ characterId, team, slot: index + 1 })));
    startBattle(name.trim() || 'Skirmish', picks, defs ?? {
      characters: [], effects: [],
    });
    onStarted();
  };

  return (
    <div className="screen">
      <Vine corner="tl" />
      <h1 className="screen__title">New battle</h1>
      <p className="screen__subtitle">Choose the combatants and their slots</p>

      <p className="section-label">Battle</p>
      <label className="sheet__stat" htmlFor="battle-name">Battle name</label>
      <input
        id="battle-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        style={{ width: '100%', background: '#1c1510', color: 'var(--parchment)', border: '1px solid var(--edge)', font: 'inherit', padding: '6px' }}
      />

      {(['player', 'enemy'] as TeamId[]).map((team) => (
        <div key={team}>
          <p className="section-label">{TEAM_LABEL[team]}</p>
          {roster[team].map((characterId, index) => (
            <div key={index} className="sheet__add">
              <label className="sheet__stat" htmlFor={`${team}-${index}`}>
                {TEAM_LABEL[team]} slot {index + 1}
              </label>
              <select
                id={`${team}-${index}`}
                value={characterId}
                onChange={(e) => choose(team, index, e.target.value)}
              >
                {defs?.characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ))}
          <div className="battle__history">
            <button type="button" disabled={roster[team].length >= 3 || !defs} onClick={() => resize(team, 1)}>
              {team === 'player' ? 'Add ally' : 'Add adversary'}
            </button>
            <button type="button" disabled={roster[team].length <= 1} onClick={() => resize(team, -1)}>
              {team === 'player' ? 'Remove ally' : 'Remove adversary'}
            </button>
          </div>
        </div>
      ))}

      <button type="button" className="battle__end-turn" onClick={begin}>Begin battle</button>
    </div>
  );
}
