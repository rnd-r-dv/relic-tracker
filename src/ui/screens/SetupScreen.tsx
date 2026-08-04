import { useMemo, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { useRoster } from '../state/RosterProvider';
import { Vine } from '../components/Vine';
import type { TeamId } from '../../domain/types';
import type { CombatantPick } from '../../domain/setup';

const TEAM_LABEL: Record<TeamId, string> = { player: 'Your band', enemy: 'Adversaries' };

export function SetupScreen({ onStarted }: { onStarted: () => void }) {
  const { startBattle } = useBattle();
  const { roster: liveRoster, registry, loading } = useRoster();
  const [name, setName] = useState('Skirmish');

  // Defaults come from whatever the roster holds. Hardcoded ids would throw
  // in createBattle the moment the author deleted one of them.
  const defaults = useMemo((): Record<TeamId, string[]> => {
    const ids = registry.characters.map((c) => c.id);
    const pick = (index: number) => ids[index % ids.length]!;
    return { player: [pick(0), pick(1)], enemy: [pick(2), pick(3)] };
  }, [registry]);

  const [picksByTeam, setPicksByTeam] = useState<Record<TeamId, string[]> | null>(null);
  const chosen = picksByTeam ?? defaults;

  const resize = (team: TeamId, delta: number) =>
    setPicksByTeam(() => {
      const next = [...chosen[team]];
      if (delta > 0 && next.length < 3) next.push(registry.characters[next.length % registry.characters.length]!.id);
      if (delta < 0 && next.length > 1) next.pop();
      return { ...chosen, [team]: next };
    });

  const choose = (team: TeamId, index: number, characterId: string) =>
    setPicksByTeam(() => ({
      ...chosen,
      [team]: chosen[team].map((existing, i) => (i === index ? characterId : existing)),
    }));

  const begin = () => {
    const picks: CombatantPick[] = (['player', 'enemy'] as TeamId[]).flatMap((team) =>
      chosen[team].map((characterId, index) => ({ characterId, team, slot: index + 1 })));
    startBattle(name.trim() || 'Skirmish', picks, liveRoster);
    onStarted();
  };

  if (loading) return <div className="screen"><p className="screen__subtitle">Loading roster…</p></div>;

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
          {chosen[team].map((characterId, index) => (
            <div key={index} className="sheet__add">
              <label className="sheet__stat" htmlFor={`${team}-${index}`}>
                {TEAM_LABEL[team]} slot {index + 1}
              </label>
              <select
                id={`${team}-${index}`}
                value={characterId}
                onChange={(e) => choose(team, index, e.target.value)}
              >
                {registry.characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ))}
          <div className="battle__history">
            <button type="button" disabled={chosen[team].length >= 3} onClick={() => resize(team, 1)}>
              {team === 'player' ? 'Add ally' : 'Add adversary'}
            </button>
            <button type="button" disabled={chosen[team].length <= 1} onClick={() => resize(team, -1)}>
              {team === 'player' ? 'Remove ally' : 'Remove adversary'}
            </button>
          </div>
        </div>
      ))}

      <button type="button" className="battle__end-turn" onClick={begin}>Begin battle</button>
    </div>
  );
}
