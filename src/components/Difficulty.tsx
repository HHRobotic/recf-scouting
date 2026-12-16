import { useEffect, useState } from 'react';
import type { TeamDetail } from '../data/types';
import { loadLevels, type EventLevel } from '../data/load';

/** How tough a team's events have been, from match scores. Information only: no rating or prediction uses it. */
export function Difficulty({ detail }: { detail: TeamDetail }) {
  const [levels, setLevels] = useState<Record<string, EventLevel> | null>(null);
  useEffect(() => { loadLevels().then(setLevels).catch(() => setLevels(null)); }, []);
  const rows = detail.events.flatMap((e) => (levels?.[e.eventId] ? [{ ...levels[e.eventId], id: e.eventId, name: e.name }] : []));
  if (!rows.length) return null;
  const mean = (k: keyof EventLevel) => Math.round(rows.reduce((a, r) => a + r[k], 0) / rows.length);
  const level = mean('level');
  const cells: [string, number][] = [['Winning score', mean('win')], ['Highest score', mean('top')], ['Playoff winning score', mean('playoff')], ['Score difference', mean('margin')]];
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h3 style={{ marginBottom: 6 }}>Competition level: {level} <span className="muted" style={{ fontSize: 13 }}>{level >= 60 ? 'higher than typical' : level <= 40 ? 'lower than typical' : 'typical'}</span></h3>
      <p className="muted" style={{ fontSize: 12.5 }}>0 to 100, from scores at the events this team played. Higher scores and closer matches raise it. Team Rating is adjusted slightly for it. Predictions are not.</p>
      <div className="statgrid">{cells.map(([l, v]) => <div key={l}><div className="l">{l}</div><div className="v num">{v}</div></div>)}</div>
      <div className="kv" style={{ marginTop: 10 }}>{rows.flatMap((r) => [<span key={`${r.id}n`}>{r.name}</span>, <span key={`${r.id}v`}>{r.level}</span>])}</div>
    </div>
  );
}
