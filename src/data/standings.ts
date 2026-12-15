import type { EventDetail } from './types';

export interface Standing { division: string; rank: number; /** True when the rank is the RECF's official rank rather than one worked out here. */ official: boolean; /** How many teams are ranked in this division. */ of: number; team: string; w: number; l: number; t: number; n: number; wp: number; sp: number; elo: number | null }

/**
 * Unofficial standings, worked out from qualification matches (no ranking points are available).
 * WP = (2 x wins + ties) / matches. SP = the losing alliance's score in each match the team played, averaged.
 * The RECF's own rank (from the rankings file) is always used for the order and the rank number when it is there, because it is accurate
 * to the competition. WP and SP are still worked out here, since ranking points are not available.
 * Without an official rank the order is WP, then SP. Elo is the team's total gain or loss across every match at the event, playoffs included.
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
    return { division: r.division, rank: 0, official: false, of: 0, team: r.team, w: r.w, l: r.l, t: r.t, n, wp: (2 * r.w + r.t) / n, sp: r.sp / n, elo: r.elo };
  });
  out.sort((a, b) => b.wp - a.wp || b.sp - a.sp || a.team.localeCompare(b.team, undefined, { numeric: true }));
  const seen = new Map<string, number>(); // rank within each division, used when there is no official rank
  const size = new Map<string, number>();
  for (const r of out) { const k = (seen.get(r.division) ?? 0) + 1; seen.set(r.division, k); r.rank = k; size.set(r.division, k); }
  // Official ranks win. Match on division and team, or on team alone when the match data carries no division.
  const ranked = (d.rankings ?? []).filter((k) => k.rank != null);
  if (ranked.length) {
    const rankedIn = (div: string) => ranked.filter((k) => !div || k.division === div).length;
    for (const r of out) {
      const hit = ranked.find((k) => k.team === r.team && (k.division === r.division || !r.division)) ?? ranked.find((k) => k.team === r.team);
      if (hit) { r.rank = hit.rank!; r.official = true; r.of = Math.max(rankedIn(hit.division), hit.rank!); }
    }
    const order = new Map(out.map((r, i) => [r, i]));
    out.sort((a, b) => a.division.localeCompare(b.division, undefined, { numeric: true }) || (a.official ? a.rank : 1e6 + order.get(a)!) - (b.official ? b.rank : 1e6 + order.get(b)!));
  }
  for (const r of out) if (!r.official) r.of = size.get(r.division) ?? 0;
  return out;
}


/** In playoffs the captain is the alliance's higher ranked team. The data's own order varies by event, so it is set from the standings. */
export function captainsFirst(d: EventDetail): EventDetail {
  const rank = new Map(computeStandings(d).map((r) => [r.team, r.rank]));
  const sort = (s: EventDetail['matchList'][number]['red']) => ({ ...s, teams: [...s.teams].sort((a, b) => (rank.get(a.code) ?? 1e6) - (rank.get(b.code) ?? 1e6)) });
  return { ...d, matchList: d.matchList.map((m) => ([3, 4, 5, 6].includes(m.round) ? { ...m, red: sort(m.red), blue: sort(m.blue) } : m)) };
}
