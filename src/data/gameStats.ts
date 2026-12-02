// Whole-game statistics from event match files, optionally limited by region (event) and grade (teams).
import { buildSeries } from './bracket';
import { normCode, type Core } from './derive';
import type { EventDetail, EventMatch, Grade } from './types';

export interface StatMatch {
  eventId: string; eventName: string; name: string; round: number;
  red: { teams: string[]; score: number }; blue: { teams: string[]; score: number };
  total: number; winner: 'red' | 'blue' | null; playoff: boolean;
  /** Sum of the four teams' Team Rating, or null when any team has none. */
  ratingSum: number | null;
}
export interface RoundUpsets { round: number; matches: number; upsets: number }
export interface GameStats {
  matches: number; events: number; ties: number;
  avgAlliance: number | null; avgWinning: number | null; avgLosing: number | null; avgTotal: number | null; avgMargin: number | null;
  quals: { matches: number; avgAlliance: number | null; red: number; blue: number; tie: number };
  playoffs: {
    matches: number; avgAlliance: number | null; ties: number;
    /** Blue is always the lower seed, so a blue win is an upset. */
    upsets: number; decided: number; byRound: RoundUpsets[];
    seriesDecided: number; seriesUpsets: number;
  };
  top: {
    competitive: StatMatch[];
    singleScore: { match: StatMatch; alliance: 'red' | 'blue'; score: number }[];
    totalScore: StatMatch[];
  };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** A match counts for a grade only when every team in it has that grade. Teams with no grade on file never match a grade filter. */
export function collectMatches(files: EventDetail[], core: Core, opts: { grade?: Grade | null } = {}): StatMatch[] {
  const out: StatMatch[] = [];
  for (const ev of files) {
    for (const m of ev.matchList) out.push(...toStat(ev, m, core, opts.grade ?? null));
  }
  return out;
}

function toStat(ev: EventDetail, m: EventMatch, core: Core, grade: Grade | null): StatMatch[] {
  if (!m.scored || m.red.score == null || m.blue.score == null || !m.red.teams.length || !m.blue.teams.length || m.round === 1) return [];
  const teams = [...m.red.teams, ...m.blue.teams].map((t) => core.byCode.get(normCode(t.code)));
  if (grade && teams.some((t) => !t || t.grade !== grade)) return [];
  const rs = m.red.score, bs = m.blue.score;
  const ratings = teams.map((t) => t?.value ?? null);
  return [{
    eventId: ev.id, eventName: ev.name, name: m.name, round: m.round,
    red: { teams: m.red.teams.map((t) => t.code), score: rs }, blue: { teams: m.blue.teams.map((t) => t.code), score: bs },
    total: rs + bs, winner: rs === bs ? null : rs > bs ? 'red' : 'blue', playoff: m.round > 2,
    ratingSum: ratings.every((r) => r != null) ? (ratings as number[]).reduce((a, b) => a + b, 0) : null,
  }];
}

export function summarize(files: EventDetail[], core: Core, opts: { grade?: Grade | null } = {}): GameStats {
  const ms = collectMatches(files, core, opts);
  const quals = ms.filter((m) => !m.playoff), po = ms.filter((m) => m.playoff);
  const scores = ms.flatMap((m) => [m.red.score, m.blue.score]);
  const decided = ms.filter((m) => m.winner);
  const winning = decided.map((m) => Math.max(m.red.score, m.blue.score)), losing = decided.map((m) => Math.min(m.red.score, m.blue.score));
  const poDecided = po.filter((m) => m.winner);
  const rounds = [...new Set(po.map((m) => m.round))].sort((a, b) => ({ 6: 1, 3: 2, 4: 3, 5: 4 } as Record<number, number>)[a] - ({ 6: 1, 3: 2, 4: 3, 5: 4 } as Record<number, number>)[b]);

  // Series level: a series is an upset when the alliance that was red (the better seed) in its first match loses it.
  let seriesDecided = 0, seriesUpsets = 0;
  for (const ev of files) {
    const keep = new Set(ms.filter((m) => m.eventId === ev.id && m.playoff).map((m) => `${m.round}|${m.name}`));
    const series = buildSeries(ev.matchList.filter((m) => keep.has(`${m.round}|${m.name}`)));
    for (const s of series) if (s.winner) { seriesDecided++; if (s.winner === 'b') seriesUpsets++; }
  }

  const compete = ms.filter((m) => m.ratingSum != null).sort((a, b) => b.ratingSum! - a.ratingSum! || a.name.localeCompare(b.name)).slice(0, 3);
  const single = ms.flatMap((m) => [{ match: m, alliance: 'red' as const, score: m.red.score }, { match: m, alliance: 'blue' as const, score: m.blue.score }]).sort((a, b) => b.score - a.score).slice(0, 3);
  const total = [...ms].sort((a, b) => b.total - a.total).slice(0, 3);

  return {
    matches: ms.length, events: new Set(ms.map((m) => m.eventId)).size, ties: ms.filter((m) => !m.winner).length,
    avgAlliance: avg(scores), avgWinning: avg(winning), avgLosing: avg(losing), avgTotal: avg(ms.map((m) => m.total)),
    avgMargin: avg(decided.map((m) => Math.abs(m.red.score - m.blue.score))),
    quals: { matches: quals.length, avgAlliance: avg(quals.flatMap((m) => [m.red.score, m.blue.score])), red: quals.filter((m) => m.winner === 'red').length, blue: quals.filter((m) => m.winner === 'blue').length, tie: quals.filter((m) => !m.winner).length },
    playoffs: {
      matches: po.length, avgAlliance: avg(po.flatMap((m) => [m.red.score, m.blue.score])), ties: po.length - poDecided.length,
      upsets: poDecided.filter((m) => m.winner === 'blue').length, decided: poDecided.length,
      byRound: rounds.map((r) => ({ round: r, matches: poDecided.filter((m) => m.round === r).length, upsets: poDecided.filter((m) => m.round === r && m.winner === 'blue').length })),
      seriesDecided, seriesUpsets,
    },
    top: { competitive: compete, singleScore: single, totalScore: total },
  };
}
