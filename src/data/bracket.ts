// Builds a playoff bracket from a flat list of playoff matches. No fixed bracket size is assumed:
// alliances keep the same teams round to round, so each alliance is traced back to the match it won to get there.
// An alliance with no earlier match is a bye. This copes with 16, 12, 8, or any in-between alliance count.
import type { EventMatch } from './types';

/** Round codes in the order they are played. */
export const BRACKET_ROUNDS = [6, 3, 4, 5] as const;
export const ROUND_TITLE: Record<number, string> = { 6: 'Round of 16', 3: 'Quarterfinals', 4: 'Semifinals', 5: 'Finals' };
export const ROUND_TAG: Record<number, string> = { 6: 'R16', 3: 'QF', 4: 'SF', 5: 'Final' };

export interface BAlliance { teams: string[]; side: 'red' | 'blue'; wins: number; points: number[]; /** Teams that played as a surrogate in some match, shown with an asterisk. */ surrogates: string[] }
export interface BSeries {
  id: string; round: number; instance: number; label: string;
  a: BAlliance; b: BAlliance;
  /** Number of matches played for this slot of the bracket (finals and replays can have several). */
  games: number;
  /** Every match of this series, in order, so a click can show them all. */
  matches: EventMatch[];
  ties: number;
  /** Set when three ties in a row gave the win to the red alliance of the third tie. */
  autoRed: { alliance: 'a' | 'b'; match: string } | null;
  played: boolean; winner: 'a' | 'b' | null;
  /** Alliance seeds (1 is best). Null when they cannot be worked out. Red is always the better seed. */
  seedA: number | null; seedB: number | null;
}
export interface BSlot { kind: 'series'; series: BSeries } 
export interface BNode {
  id: string; col: number; row: number; series: BSeries;
  /** For each alliance (a, b): the series it came from, or null when it entered this round on a bye. */
  from: [string | null, string | null];
}
export interface BGhost { id: string; col: number; row: number; teams: string[]; toNode: string; slot: 0 | 1 }
export interface Bracket { columns: number[]; nodes: BNode[]; ghosts: BGhost[]; rows: number }

const codes = (side: EventMatch['red']) => side.teams.map((t) => t.code); // keeps the display order (captain first)
const overlap = (x: string[], y: string[]) => x.filter((c) => y.includes(c)).length;

export function buildSeries(matches: EventMatch[]): BSeries[] {
  const by = new Map<string, EventMatch[]>();
  for (const m of matches) if ((BRACKET_ROUNDS as readonly number[]).includes(m.round)) {
    const k = `${m.round}-${m.instance}`;
    by.set(k, [...(by.get(k) ?? []), m]);
  }
  const out: BSeries[] = [];
  for (const [k, ms] of by) {
    ms.sort((x, y) => x.matchnum - y.matchnum);
    const first = ms[0];
    const a: BAlliance = { teams: codes(first.red), side: 'red', wins: 0, points: [], surrogates: [] };
    const b: BAlliance = { teams: codes(first.blue), side: 'blue', wins: 0, points: [], surrogates: [] };
    let played = false, ties = 0, tieRun = 0;
    let autoRed: BSeries['autoRed'] = null;
    for (const m of ms) {
      // Sides can swap between games of a series, so match each side to an alliance by team overlap.
      const redIsA = overlap(codes(m.red), a.teams) >= overlap(codes(m.red), b.teams);
      const [sa, sb] = redIsA ? [m.red, m.blue] : [m.blue, m.red];
      for (const [al, side] of [[a, sa], [b, sb]] as const) for (const t of side.teams) if (t.sitting && !al.surrogates.includes(t.code)) al.surrogates.push(t.code);
      if (sa.score == null || sb.score == null || !m.scored) continue;
      played = true;
      a.points.push(sa.score); b.points.push(sb.score);
      if (sa.score > sb.score) { a.wins++; tieRun = 0; }
      else if (sb.score > sa.score) { b.wins++; tieRun = 0; }
      else {
        ties++; tieRun++;
        // Three ties in a row: the win goes to the red alliance (of the third tie) automatically.
        if (tieRun >= 3 && !autoRed) autoRed = { alliance: redIsA ? 'a' : 'b', match: m.name };
      }
    }
    const total = (x: number[]) => x.reduce((p, q) => p + q, 0);
    const winner = !played ? null : autoRed ? autoRed.alliance : a.wins !== b.wins ? (a.wins > b.wins ? 'a' : 'b') : total(a.points) !== total(b.points) ? (total(a.points) > total(b.points) ? 'a' : 'b') : null;
    const round = first.round, instance = first.instance;
    out.push({ id: k, round, instance, label: round === 5 ? 'Final' : `${ROUND_TAG[round]} ${instance}`, a, b, games: ms.length, matches: ms, ties, autoRed, played, winner, seedA: null, seedB: null });
  }
  out.sort((x, y) => BRACKET_ROUNDS.indexOf(x.round as 6) - BRACKET_ROUNDS.indexOf(y.round as 6) || x.instance - y.instance);
  assignSeeds(out);
  return out;
}

/**
 * The bracket is a fixed 16 seed tree. Round of 16 slot k pits these seeds against each other (better seed first):
 * R16-1 is 1v16, R16-2 is 8v9, R16-3 is 4v13, R16-4 is 5v12, R16-5 is 2v15, R16-6 is 7v10, R16-7 is 3v14, R16-8 is 6v11.
 * Quarterfinal j takes the winners of R16 slots 2j-1 and 2j, semifinal i takes quarterfinals 2i-1 and 2i, and the final takes both semifinals.
 * With fewer than 16 alliances the missing seeds just never appear, and the better seed of each pair walks through on a bye.
 * Red is always the better seed, so blue is the lower seed in every playoff match.
 */
export const R16_PAIRS: [number, number][] = [[1, 16], [8, 9], [4, 13], [5, 12], [2, 15], [7, 10], [3, 14], [6, 11]];
const CHILD_ROUND: Record<number, number> = { 3: 6, 4: 3, 5: 4 };
const SPAN: Record<number, number> = { 6: 1, 3: 2, 4: 4, 5: 8 }; // how many R16 slots a node covers

/** Every seed that could ever reach this spot in the bracket. */
export function subtreeSeeds(round: number, instance: number): number[] {
  const first = (instance - 1) * SPAN[round];
  return R16_PAIRS.slice(first, first + SPAN[round]).flat();
}

/** How many separate alliances appear anywhere in the playoffs (alliances keep their teams, so overlapping team lists are the same alliance). */
export function countAlliances(series: BSeries[]): number {
  const groups: string[][] = [];
  for (const al of series.flatMap((s) => [s.a.teams, s.b.teams])) {
    const hit = groups.filter((g) => g.some((c) => al.includes(c)));
    const merged = [...new Set([...hit.flat(), ...al])];
    for (const h of hit) groups.splice(groups.indexOf(h), 1);
    groups.push(merged);
  }
  return groups.length;
}

export const winnerSeed = (s: BSeries): number | null => (s.winner === 'a' ? s.seedA : s.winner === 'b' ? s.seedB : null);

function assignSeeds(series: BSeries[]) {
  if (!series.length) return;
  const n = countAlliances(series);
  const present = (seeds: number[]) => seeds.filter((x) => x <= n);
  const find = (round: number, instance: number) => series.find((x) => x.round === round && x.instance === instance);
  for (const s of series) { // already in round order
    if (s.round === 6) {
      const pair = R16_PAIRS[s.instance - 1];
      if (pair) { s.seedA = pair[0]; s.seedB = pair[1]; }
      continue;
    }
    const childRound = CHILD_ROUND[s.round];
    const kids = [find(childRound, 2 * s.instance - 1), find(childRound, 2 * s.instance)];
    const sides = [s.a, s.b];
    const seeds: (number | null)[] = [null, null];
    const used = new Set<number>();
    // An alliance that won a match in the round before keeps the seed it had.
    sides.forEach((side, i) => {
      kids.forEach((k, ki) => {
        if (seeds[i] != null || used.has(ki) || !k || k.winner == null) return;
        const w = k[k.winner];
        if (w.teams.some((c) => side.teams.includes(c))) { seeds[i] = winnerSeed(k); used.add(ki); }
      });
    });
    // An alliance with no earlier match came through on a bye from the side of the tree that has no match: its seed is the best one there.
    const open = [0, 1].filter((ki) => !used.has(ki) && !kids[ki]).map((ki) => Math.min(...present(subtreeSeeds(childRound, 2 * s.instance - 1 + ki)), Infinity));
    const byes = [0, 1].filter((i) => seeds[i] == null);
    if (byes.length === 2 && open.length === 2) { const [lo, hi] = [...open].sort((x, y) => x - y); seeds[0] = lo; seeds[1] = hi; } // red is the better seed
    else if (byes.length === 1 && open.length >= 1) seeds[byes[0]] = open[0];
    s.seedA = seeds[0] != null && Number.isFinite(seeds[0]) ? seeds[0] : null;
    s.seedB = seeds[1] != null && Number.isFinite(seeds[1]) ? seeds[1] : null;
  }
}

export function buildBracket(matches: EventMatch[]): Bracket | null {
  const series = buildSeries(matches);
  if (!series.length) return null;
  const columns = BRACKET_ROUNDS.filter((r) => series.some((s) => s.round === r)) as number[];
  const colOf = (r: number) => columns.indexOf(r);
  const byId = new Map(series.map((s) => [s.id, s]));

  // Which series fed each alliance? Look only at the previous column, take the winner that shares the most teams.
  const feeder = (s: BSeries, side: 'a' | 'b'): BSeries | null => {
    const c = colOf(s.round);
    if (c === 0) return null;
    const mine = s[side].teams;
    let best: BSeries | null = null, bestOverlap = 0;
    for (const p of series.filter((x) => colOf(x.round) === c - 1)) {
      const o = Math.max(overlap(mine, p.a.teams), overlap(mine, p.b.teams));
      if (o > bestOverlap) { best = p; bestOverlap = o; }
    }
    return best;
  };
  const from = new Map<string, [BSeries | null, BSeries | null]>(series.map((s) => [s.id, [feeder(s, 'a'), feeder(s, 'b')]]));
  const claimed = new Set<string>();
  const nodes = new Map<string, BNode>(), ghosts: BGhost[] = [];
  let nextRow = 0;

  // Place a series so that it sits halfway between the two things that lead into it.
  const place = (s: BSeries): number => {
    claimed.add(s.id);
    const c = colOf(s.round);
    const [fa, fb] = from.get(s.id)!;
    const ys: number[] = [];
    ([fa, fb] as (BSeries | null)[]).forEach((f, i) => {
      if (f && !claimed.has(f.id)) ys.push(place(f));
      else if (c > 0) { // bye (or a feeder already used elsewhere): draw a ghost card in the previous column
        const row = nextRow++;
        ghosts.push({ id: `${s.id}-bye-${i}`, col: c - 1, row, teams: i === 0 ? s.a.teams : s.b.teams, toNode: s.id, slot: i as 0 | 1 });
        ys.push(row);
      }
    });
    const row = ys.length ? ys.reduce((p, q) => p + q, 0) / ys.length : nextRow++;
    nodes.set(s.id, { id: s.id, col: c, row, series: s, from: [fa && nodes.has(fa.id) ? fa.id : null, fb && nodes.has(fb.id) ? fb.id : null] });
    return row;
  };
  const last = series.filter((s) => colOf(s.round) === columns.length - 1);
  last.forEach(place);
  series.filter((s) => !claimed.has(s.id)).forEach(place); // anything not reachable from the final still gets drawn
  void byId;
  return { columns, nodes: [...nodes.values()], ghosts, rows: Math.max(nextRow, 1) };
}
