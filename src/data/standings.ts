import type { EventDetail } from './types';

export interface Standing { division: string; rank: number; team: string; w: number; l: number; t: number; n: number; wp: number; sp: number; elo: number | null }

/**
 * Unofficial standings, worked out from qualification matches (no ranking points are available).
 * WP = (2 x wins + ties) / matches. SP = the losing alliance's score in each match the team played, averaged.
 * Ordered by WP, then SP. Elo is the team's total gain or loss across every match at the event, playoffs included.
 */
export function computeStandings(d: EventDetail): Standing[] {
  const m = new Map<string, { division: string; team: string; w: number; l: number; t: number; sp: number; elo: number | null }>();
  const row = (division: string, team: string) => {
    const k = `${division}|${team}`;
    if (!m.has(k)) m.set(k, { division, team, w: 0, l: 0, t: 0, sp: 0, elo: null });
    return m.get(k)!;
  };
  for (const x of d.matchList) {
    const div = x.division ?? '';
    for (const side of [x.red, x.blue]) for (const t of side.teams) if (t.eloDelta != null) { const r = row(div, t.code); r.elo = (r.elo ?? 0) + t.eloDelta; }
    if (x.round !== 2 || !x.scored || x.red.score == null || x.blue.score == null) continue;
    const loser = Math.min(x.red.score, x.blue.score);
    for (const [mine, theirs, side] of [[x.red.score, x.blue.score, x.red], [x.blue.score, x.red.score, x.blue]] as const)
      for (const t of side.teams) {
        if (t.sitting) continue; // a surrogate match does not count for the team
        const r = row(div, t.code);
        mine > theirs ? r.w++ : mine < theirs ? r.l++ : r.t++;
        r.sp += loser;
      }
  }
  const out = [...m.values()].filter((r) => r.w + r.l + r.t > 0).map((r) => {
    const n = r.w + r.l + r.t;
    return { division: r.division, rank: 0, team: r.team, w: r.w, l: r.l, t: r.t, n, wp: (2 * r.w + r.t) / n, sp: r.sp / n, elo: r.elo };
  });
  out.sort((a, b) => b.wp - a.wp || b.sp - a.sp || a.team.localeCompare(b.team, undefined, { numeric: true }));
  const seen = new Map<string, number>(); // rank within each division
  for (const r of out) { const k = (seen.get(r.division) ?? 0) + 1; seen.set(r.division, k); r.rank = k; }
  return out;
}

