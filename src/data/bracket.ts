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
}
export interface BSlot { kind: 'series'; series: BSeries } 
export interface BNode {
  id: string; col: number; row: number; series: BSeries;
  /** For each alliance (a, b): the series it came from, or null when it entered this round on a bye. */
  from: [string | null, string | null];
}
export interface BGhost { id: string; col: number; row: number; teams: string[]; toNode: string; slot: 0 | 1 }
export interface Bracket { columns: number[]; nodes: BNode[]; ghosts: BGhost[]; rows: number }

const codes = (side: EventMatch['red']) => side.teams.map((t) => t.code).sort();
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
    out.push({ id: k, round, instance, label: round === 5 ? 'Final' : `${ROUND_TAG[round]} ${instance}`, a, b, games: ms.length, matches: ms, ties, autoRed, played, winner });
  }
  return out.sort((x, y) => BRACKET_ROUNDS.indexOf(x.round as 6) - BRACKET_ROUNDS.indexOf(y.round as 6) || x.instance - y.instance);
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
