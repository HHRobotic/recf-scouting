import { describe, expect, it } from 'vitest';
import { computeStandings } from './standings';
import type { EventDetail, EventMatch } from './types';

const T = (code: string, eloDelta: number | null = null, sitting = false) => ({ code, name: '', sitting, eloDelta, eloAfter: null });
let id = 0;
const M = (round: number, red: string[], rs: number, blue: string[], bs: number, o: { div?: string; elo?: number; sitting?: string[]; scored?: boolean } = {}): EventMatch => ({
  division: o.div ?? '1', timeEstimated: false, id: String(++id), name: '', round, instance: 1, matchnum: id, scheduled: null, field: null, scored: o.scored ?? true,
  red: { score: rs, teams: red.map((c) => T(c, o.elo ?? null, o.sitting?.includes(c))) }, blue: { score: bs, teams: blue.map((c) => T(c, o.elo != null ? -o.elo : null, o.sitting?.includes(c))) },
});
const ev = (matchList: EventMatch[], rankings: { division?: string; rank: number | null; team: string }[] = []) => ({ matchList, rankings: rankings.map((r) => ({ division: '1', ...r })) } as unknown as EventDetail);

describe('event standings', () => {
  const s = computeStandings(ev([
    M(2, ['A'], 50, ['B'], 30), // A wins: loser score 30
    M(2, ['A'], 40, ['C'], 40), // tie: loser score 40
    M(2, ['B'], 70, ['C'], 20), // B wins: loser score 20
  ]));
  const by = Object.fromEntries(s.map((r) => [r.team, r]));
  it('average WP is (2 x wins + ties) / matches', () => {
    expect(by.A.wp).toBeCloseTo((2 * 1 + 1) / 2); // 1.5
    expect(by.B.wp).toBeCloseTo((2 * 1 + 0) / 2); // 1.0
    expect(by.C.wp).toBeCloseTo((0 + 1) / 2);     // 0.5
  });
  it('average SP is the losing alliance score in each match the team played', () => {
    expect(by.A.sp).toBeCloseTo((30 + 40) / 2);
    expect(by.B.sp).toBeCloseTo((30 + 20) / 2);
    expect(by.C.sp).toBeCloseTo((40 + 20) / 2);
  });
  it('orders by WP, and ranks start at 1', () => { expect(s.map((r) => r.team)).toEqual(['A', 'B', 'C']); expect(s.map((r) => r.rank)).toEqual([1, 2, 3]); });
  it('breaks a WP tie with SP', () => {
    const r = computeStandings(ev([M(2, ['X'], 60, ['Y'], 10), M(2, ['Z'], 60, ['W'], 50), M(2, ['X'], 0, ['Z'], 0)]));
    // X: win then tie = 1.5 WP, SP (10+0)/2 = 5. Z: win then tie = 1.5 WP, SP (50+0)/2 = 25. Z must rank above X.
    expect(r.map((x) => x.team).slice(0, 2)).toEqual(['Z', 'X']);
  });
  it('ignores playoffs and unscored matches for WP and SP, but counts playoffs for Elo', () => {
    const r = computeStandings(ev([M(2, ['A'], 50, ['B'], 30, { elo: 5 }), M(5, ['A'], 90, ['B'], 10, { elo: 3 }), M(2, ['A'], 0, ['B'], 0, { scored: false })]));
    const a = r.find((x) => x.team === 'A')!;
    expect(a.n).toBe(1); expect(a.elo).toBeCloseTo(8); expect(r.find((x) => x.team === 'B')!.elo).toBeCloseTo(-8);
  });
  it('a surrogate match does not count for the surrogate team', () => {
    const r = computeStandings(ev([M(2, ['A', 'S'], 50, ['B'], 30, { sitting: ['S'] })]));
    expect(r.find((x) => x.team === 'S')).toBeUndefined(); expect(r.find((x) => x.team === 'A')!.n).toBe(1);
  });
  it('ranks separately inside each division', () => {
    const r = computeStandings(ev([M(2, ['A'], 50, ['B'], 30, { div: '1' }), M(2, ['C'], 50, ['D'], 30, { div: '2' })]));
    expect(r.filter((x) => x.rank === 1).map((x) => x.team).sort()).toEqual(['A', 'C']);
  });
  it('Elo stays null when no changes are published', () => { expect(computeStandings(ev([M(2, ['A'], 1, ['B'], 0)]))[0].elo).toBeNull(); });
});

describe('official ranks', () => {
  const games = [M(2, ['A'], 50, ['B'], 30), M(2, ['A'], 40, ['C'], 40), M(2, ['B'], 70, ['C'], 20)];
  it('the official rank decides order and number, while WP and SP are still calculated', () => {
    const r = computeStandings(ev(games, [{ rank: 1, team: 'C' }, { rank: 2, team: 'A' }, { rank: 3, team: 'B' }]));
    expect(r.map((x) => [x.team, x.rank])).toEqual([['C', 1], ['A', 2], ['B', 3]]);
    const a = r.find((x) => x.team === 'A')!;
    expect(a.wp).toBeCloseTo(1.5); expect(a.sp).toBeCloseTo(35); expect(a.official).toBe(true); expect(a.of).toBe(3);
  });
  it('without official ranks it falls back to WP then SP', () => {
    const r = computeStandings(ev(games));
    expect(r.map((x) => x.team)).toEqual(['A', 'B', 'C']); expect(r.every((x) => !x.official)).toBe(true);
  });
  it('a team missing from the rankings is placed after the ranked teams', () => {
    const r = computeStandings(ev(games, [{ rank: 1, team: 'C' }, { rank: 2, team: 'B' }]));
    expect(r.map((x) => x.team)).toEqual(['C', 'B', 'A']); expect(r[2].official).toBe(false);
  });
  it('a rank of null is ignored', () => { expect(computeStandings(ev(games, [{ rank: null, team: 'C' }])).every((x) => !x.official)).toBe(true); });
});
