import { useMemo } from 'react';
import type { Team } from '../data/types';
import { TeamLink } from './team';

// Fitted on real RECF matches: pre-match Elo, win record and matches played. Beat Elo alone on later, unseen dates.
const strength = (t: Team) => (2.969 * (t.rating ?? 1500)) / 400 + (2.146 * (t.wins - t.losses)) / (t.matches + 8) + (1.882 * Math.log1p(t.matches)) / 4;
const QUAL_MATCHES = 5;
const RUNS = 1000;

/** Plays the qualification rounds many times with random partners and opponents. */
export function forecast(teams: Team[]) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const s = teams.map(strength);
  const total = teams.map(() => ({ rank: 0, wp: 0, top: 0 }));
  for (let run = 0; run < RUNS; run++) {
    const wp = s.map(() => 0), played = s.map(() => 0);
    for (let round = 0; round < QUAL_MATCHES; round++) {
      const order = s.map((_, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      while (order.length % 4) order.push(order[order.length % s.length]);
      for (let i = 0; i < order.length; i += 4) {
        const [a, b, c, d] = order.slice(i, i + 4);
        const red = rnd() < 1 / (1 + Math.exp((s[c] + s[d] - s[a] - s[b]) / 2));
        [a, b, c, d].forEach((t, k) => { played[t]++; if ((k < 2) === red) wp[t] += 2; });
      }
    }
    wp.map((w, i) => ({ i, avg: w / played[i], tie: rnd() })).sort((a, b) => b.avg - a.avg || a.tie - b.tie)
      .forEach((r, pos) => { total[r.i].rank += pos + 1; total[r.i].wp += r.avg; if (pos < 4) total[r.i].top++; });
  }
  return teams.map((t, i) => ({ team: t, rank: total[i].rank / RUNS, wp: total[i].wp / RUNS, top: total[i].top / RUNS })).sort((a, b) => a.rank - b.rank);
}

export function PlacementCard({ teams }: { teams: Team[] }) {
  const rows = useMemo(() => forecast(teams), [teams]);
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h3>Qualification forecast</h3>
      <p className="muted" style={{ fontSize: 13 }}>An estimate from past results, assuming {QUAL_MATCHES} matches each with random partners. The real schedule will change it.</p>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th className="r">#</th><th>Team</th><th className="r">Avg place</th><th className="r">WP avg</th><th className="r">Top 4</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.team.team}><td className="r">{i + 1}</td><td><TeamLink code={r.team.team} className="teamlink">{r.team.team}</TeamLink></td><td className="r num">~{r.rank.toFixed(1)}</td><td className="r num">~{r.wp.toFixed(2)}</td><td className="r num">~{Math.round(r.top * 100)}%</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
