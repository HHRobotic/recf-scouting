// Alliances of a playoff bracket, in seed order, with each one's chance to win the whole thing.
// The chances come from the match predictor, played out exactly over the bracket tree, so they always add up to 100%:
// P(win everything) = P(win round 1) x P(win round 2) ... summed over every opponent the alliance could meet on the way.
// Results so far are respected: a finished series is certain, and a series in progress starts from its current score.
import { BEST_OF_THREE_FINALS_PATTERN } from '../config/constants';
import { buildSeries, countAlliances, R16_PAIRS, type BSeries } from './bracket';
import type { EventMatch } from './types';

/** Does this event play a best-of-three final? Only Worlds-qualifying events and the World Championship do. */
export const hasBestOfThreeFinal = (event: { level: string | null; name: string; eventType?: string | null }) =>
  BEST_OF_THREE_FINALS_PATTERN.test(`${event.level ?? ''} ${event.name}`);

export interface Alliance {
  seed: number;
  /** Teams in display order, captain first. Empty when the alliance has not appeared in a match yet. */
  teams: string[];
  surrogates: string[];
  seriesWon: number;
  seriesLost: number;
  status: 'champion' | 'alive' | 'eliminated';
  /** Round code (6, 3, 4, 5) the alliance was knocked out in. */
  outIn: number | null;
  /** Chance to win the whole bracket, 0 to 100. */
  titleChance: number;
  /** How many series this alliance is expected to win (byes do not count), from the same model. */
  expectedWins: number;
  /** Deepest round the alliance has at least an even chance of reaching: a round code, or 0 for winning the bracket. */
  projected: number;
}
export interface AllianceTable { alliances: Alliance[]; size: number; champion: number | null; finalWinsNeeded: number }

/** Chance an alliance wins a series, given the chance q it wins one match and the wins each side already has. Ties replay, so they are ignored. */
export function seriesWinProbability(q: number, winsA: number, winsB: number, winsNeeded: number): number {
  if (winsA >= winsNeeded) return 1;
  if (winsB >= winsNeeded) return 0;
  return q * seriesWinProbability(q, winsA + 1, winsB, winsNeeded) + (1 - q) * seriesWinProbability(q, winsA, winsB + 1, winsNeeded);
}

interface State { wins: Map<number, number>; winner: number | null; loser: number | null }

/** Round a list of percentages to one decimal place so the rounded values still add up to exactly 100.0 (largest remainder). */
export function roundToTenths(values: number[]): number[] {
  const tenths = values.map((v) => v * 10);
  const floors = tenths.map(Math.floor);
  let left = Math.round(tenths.reduce((a, b) => a + b, 0)) - floors.reduce((a, b) => a + b, 0);
  const order = tenths.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r);
  for (const { i } of order) { if (left <= 0) break; floors[i]++; left--; }
  return floors.map((v) => v / 10);
}

/**
 * @param winProb chance that alliance A (team codes) beats alliance B in one match. Colors do not matter to the model.
 */
export function buildAlliances(matches: EventMatch[], winProb: (a: string[], b: string[]) => number, opts: { bestOfThreeFinal?: boolean; /** Predict from scratch, as if no playoff match had been played. */ ignoreResults?: boolean } = {}): AllianceTable | null {
  const series = buildSeries(matches);
  if (!series.length) return null;
  // Wins needed in the final: 2 for a best-of-three. If more than one final match was really played it is best of three whatever the event type says.
  const final = series.find((x) => x.round === 5);
  const finalNeed = opts.bestOfThreeFinal || (final != null && final.a.wins + final.b.wins > 1) ? 2 : 1;
  const need = (round: number) => (round === 5 ? finalNeed : 1);
  const n = countAlliances(series);
  const roster = new Map<number, { teams: string[]; surrogates: string[] }>();
  const keep = (seed: number | null, al: BSeries['a']) => { if (seed != null && !roster.has(seed)) roster.set(seed, { teams: al.teams, surrogates: al.surrogates }); };
  series.forEach((s) => { keep(s.seedA, s.a); keep(s.seedB, s.b); });

  const state = new Map<string, State>();
  const rows = new Map<number, Alliance>();
  const row = (seed: number): Alliance => {
    if (!rows.has(seed)) rows.set(seed, { seed, teams: roster.get(seed)?.teams ?? [], surrogates: roster.get(seed)?.surrogates ?? [], seriesWon: 0, seriesLost: 0, status: 'alive', outIn: null, titleChance: 0, projected: 0, expectedWins: 0 });
    return rows.get(seed)!;
  };
  for (const s of series) {
    const wins = new Map<number, number>();
    if (s.seedA != null) wins.set(s.seedA, s.a.wins);
    if (s.seedB != null) wins.set(s.seedB, s.b.wins);
    const k = need(s.round);
    // Three ties in a row hands the series to red, whatever the score.
    const winner = s.autoRed ? (s.autoRed.alliance === 'a' ? s.seedA : s.seedB) : s.a.wins >= k ? s.seedA : s.b.wins >= k ? s.seedB : null;
    const loser = winner == null ? null : winner === s.seedA ? s.seedB : s.seedA;
    if (opts.ignoreResults) continue;
    state.set(`${s.round}-${s.instance}`, { wins, winner, loser });
    if (winner != null && loser != null) {
      row(winner).seriesWon++; const l = row(loser); l.seriesLost++; l.status = 'eliminated'; l.outIn = s.round;
    }
  }

  // Cache of single-match win chances between seeds.
  const cache = new Map<string, number>();
  const q = (a: number, b: number) => {
    const key = `${a}-${b}`;
    if (!cache.has(key)) {
      const ta = roster.get(a)?.teams ?? [], tb = roster.get(b)?.teams ?? [];
      const p = ta.length && tb.length ? winProb(ta, tb) : 0.5; // an alliance we know nothing about is a coin flip
      cache.set(key, Math.min(1, Math.max(0, p))); cache.set(`${b}-${a}`, 1 - Math.min(1, Math.max(0, p)));
    }
    return cache.get(key)!;
  };

  const expected = new Map<number, number>();
  const projected = new Map<number, number>(); // rounds are visited earliest first, so later ones overwrite
  const CHILD: Record<number, number> = { 3: 6, 4: 3, 5: 4 };
  const combine = (round: number, instance: number, left: Map<number, number>, right: Map<number, number>): Map<number, number> => {
    const st = state.get(`${round}-${instance}`);
    if (st?.winner != null) return new Map([[st.winner, 1]]); // already decided (not counted as an expected win: it is a fact)
    if (!left.size) return right;
    if (!right.size) return left;
    for (const [seed, p] of [...left, ...right]) if (p >= 0.5) projected.set(seed, round);
    const out = new Map<number, number>();
    const add = (seed: number, p: number) => out.set(seed, (out.get(seed) ?? 0) + p);
    for (const [a, pa] of left) for (const [b, pb] of right) {
      const pSeries = seriesWinProbability(q(a, b), st?.wins.get(a) ?? 0, st?.wins.get(b) ?? 0, need(round));
      add(a, pa * pb * pSeries); add(b, pa * pb * (1 - pSeries));
    }
    for (const [seed, pw] of out) expected.set(seed, (expected.get(seed) ?? 0) + pw); // P(reach this match and win it)
    return out;
  };
  const dist = (round: number, instance: number): Map<number, number> => {
    if (round === 6) {
      const seeds = (R16_PAIRS[instance - 1] ?? []).filter((x) => x <= n);
      if (seeds.length === 0) return new Map();
      if (seeds.length === 1) return new Map([[seeds[0], 1]]);
      return combine(6, instance, new Map([[seeds[0], 1]]), new Map([[seeds[1], 1]]));
    }
    return combine(round, instance, dist(CHILD[round], 2 * instance - 1), dist(CHILD[round], 2 * instance));
  };

  const title = dist(5, 1);
  const total = [...title.values()].reduce((a, b) => a + b, 0) || 1;
  for (let seed = 1; seed <= n; seed++) row(seed);
  for (const [seed, p] of title) row(seed).titleChance = (p / total) * 100;
  for (const [seed, w] of expected) row(seed).expectedWins = w;
  for (const r of rows.values()) r.projected = r.titleChance >= 50 ? 0 : projected.get(r.seed) ?? 0;
  const finalState = state.get('5-1');
  const champion = finalState?.winner ?? null;
  if (champion != null) row(champion).status = 'champion';
  const alliances = [...rows.values()].sort((a, b) => a.seed - b.seed);
  // Round so the displayed numbers add up to exactly 100.0.
  const rounded = roundToTenths(alliances.map((a) => a.titleChance));
  alliances.forEach((a, i) => { a.titleChance = rounded[i]; });
  return { alliances, size: n, champion, finalWinsNeeded: finalNeed };
}
