import { describe, expect, it } from 'vitest';
import { buildBracket, buildSeries, R16_PAIRS } from './bracket';
import { buildAlliances, hasBestOfThreeFinal, roundToTenths, seriesWinProbability } from './alliances';
import type { EventMatch } from './types';

type Result = 'hi' | 'lo' | 'tie';
const TAG = { 6: 'R16', 3: 'QF', 4: 'SF', 5: 'F' } as const;
const CHILD: Record<number, number> = { 3: 6, 4: 3, 5: 4 };

/**
 * Simulate a playoff with the official numbering: R16 slot k is R16_PAIRS[k-1], QF j takes R16 2j-1 and 2j, and so on.
 * Alliance i has teams `${i}A` and `${i}B`. Red is always the better seed. By default the better seed wins every match.
 * `results` can script any series, keyed like "6-2" (round-instance), as a list of Result per match; `stopAfter` leaves later rounds unplayed.
 */
function simulate(n: number, opts: { results?: Record<string, Result[]>; stopAfterRound?: number; unplayed?: boolean } = {}): EventMatch[] {
  const out: EventMatch[] = [];
  let id = 0;
  const team = (c: string) => ({ code: c, name: '', sitting: false, eloDelta: null, eloAfter: null });
  const mk = (round: number, inst: number, num: number, red: number, blue: number, r: Result): EventMatch => ({
    division: null, timeEstimated: false, id: String(++id), name: `${TAG[round as 6]} ${inst}-${num}`, round, instance: inst, matchnum: num, scheduled: null, field: null, scored: !opts.unplayed,
    red: { score: opts.unplayed ? null : r === 'hi' ? 80 : r === 'tie' ? 50 : 40, teams: [team(`${red}A`), team(`${red}B`)] }, blue: { score: opts.unplayed ? null : r === 'lo' ? 80 : r === 'tie' ? 50 : 40, teams: [team(`${blue}A`), team(`${blue}B`)] },
  });
  const node = (round: number, inst: number): number | null => {
    if (round === 6) {
      const pr = R16_PAIRS[inst - 1].filter((x) => x <= n);
      if (pr.length === 2) return play(6, inst, pr[0], pr[1]);
      return pr[0] ?? null;
    }
    const l = node(CHILD[round], 2 * inst - 1), r = node(CHILD[round], 2 * inst);
    if (l && r) return play(round, inst, Math.min(l, r), Math.max(l, r));
    return l ?? r;
  };
  const play = (round: number, inst: number, hi: number, lo: number): number | null => {
    if (opts.stopAfterRound != null && roundOrder(round) > roundOrder(opts.stopAfterRound)) return null;
    const plan = opts.results?.[`${round}-${inst}`] ?? ['hi'];
    plan.forEach((r, i) => out.push(mk(round, inst, i + 1, hi, lo, r)));
    const hiWins = plan.filter((r) => r === 'hi').length, loWins = plan.filter((r) => r === 'lo').length;
    return hiWins >= loWins ? hi : lo;
  };
  node(5, 1);
  return out;
}
const roundOrder = (r: number) => ({ 6: 1, 3: 2, 4: 3, 5: 4 } as Record<number, number>)[r];
const seedsOf = (ms: EventMatch[], round: number) => buildSeries(ms).filter((s) => s.round === round).map((s) => [s.instance, s.seedA, s.seedB]);

describe('bracket builder', () => {
  it('16 alliances: R16, QF, SF, Final with no byes', () => {
    const b = buildBracket(simulate(16))!;
    expect(b.columns).toEqual([6, 3, 4, 5]);
    expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(8);
    expect(b.ghosts).toHaveLength(0); expect(b.nodes).toHaveLength(15);
    expect(b.nodes.filter((n) => n.col === 3 && n.series.winner === 'a')).toHaveLength(1);
  });
  it('12 alliances: only R16 slots 2, 4, 6, 8 are played, and the top 4 seeds get byes', () => {
    const ms = simulate(12);
    expect(seedsOf(ms, 6).map((x) => x[0])).toEqual([2, 4, 6, 8]);
    const b = buildBracket(ms)!;
    expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(4);
    expect(b.ghosts.map((g) => g.teams[0]).sort()).toEqual(['1A', '2A', '3A', '4A']);
  });
  it('8 alliances: quarterfinals only, no byes', () => { const b = buildBracket(simulate(8))!; expect(b.columns).toEqual([3, 4, 5]); expect(b.ghosts).toHaveLength(0); });
  it('10 alliances: R16 slots 2 and 6, six byes', () => {
    const ms = simulate(10);
    expect(seedsOf(ms, 6).map((x) => x[0])).toEqual([2, 6]);
    expect(buildBracket(ms)!.ghosts).toHaveLength(6);
  });
  it('6 alliances: seeds 1 and 2 skip the quarterfinals', () => {
    const b = buildBracket(simulate(6))!;
    expect(b.columns).toEqual([3, 4, 5]); expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(2);
    expect(b.ghosts.map((g) => g.teams[0]).sort()).toEqual(['1A', '2A']);
  });
  it('a best-of-three final keeps all of its matches', () => {
    const s = buildSeries(simulate(8, { results: { '5-1': ['hi', 'lo', 'hi'] } })).find((x) => x.round === 5)!;
    expect(s.games).toBe(3); expect(s.a.wins).toBe(2); expect(s.b.wins).toBe(1); expect(s.winner).toBe('a');
  });
  it('each winner links to the match it came from, and rows never collide in a column', () => {
    for (const n of [16, 12, 10, 8, 6, 4]) {
      const b = buildBracket(simulate(n))!;
      for (const col of b.columns.keys()) {
        const rows = [...b.nodes.filter((x) => x.col === col).map((x) => x.row), ...b.ghosts.filter((g) => g.col === col).map((g) => g.row)];
        expect(new Set(rows).size, `alliances=${n} col=${col}`).toBe(rows.length);
      }
    }
    const f = buildBracket(simulate(16))!.nodes.find((n) => n.col === 3)!;
    expect(f.from.every(Boolean)).toBe(true);
  });
  it('returns null when there are no playoff matches', () => { expect(buildBracket([])).toBeNull(); });
  it('an unfinished bracket draws unplayed rounds with no winner', () => {
    const b = buildBracket(simulate(16, { stopAfterRound: 3 }))!;
    expect(b.columns).toEqual([6, 3]);
  });
});

describe('alliance seeds', () => {
  it('R16 slots follow the official pairs, red being the better seed', () => {
    expect(seedsOf(simulate(16), 6)).toEqual([[1, 1, 16], [2, 8, 9], [3, 4, 13], [4, 5, 12], [5, 2, 15], [6, 7, 10], [7, 3, 14], [8, 6, 11]]);
  });
  it('16 alliances carry seeds down through every round', () => {
    const ms = simulate(16);
    expect(seedsOf(ms, 3)).toEqual([[1, 1, 8], [2, 4, 5], [3, 2, 7], [4, 3, 6]]);
    expect(seedsOf(ms, 4)).toEqual([[1, 1, 4], [2, 2, 3]]);
    expect(seedsOf(ms, 5)).toEqual([[1, 1, 2]]);
  });
  it('12 alliances: the byes get their seeds', () => {
    const ms = simulate(12);
    expect(seedsOf(ms, 3)).toEqual([[1, 1, 8], [2, 4, 5], [3, 2, 7], [4, 3, 6]]);
    expect(seedsOf(ms, 5)).toEqual([[1, 1, 2]]);
  });
  it('8 alliances (quarterfinals only): seeds come from the tree', () => {
    expect(seedsOf(simulate(8), 3)).toEqual([[1, 1, 8], [2, 4, 5], [3, 2, 7], [4, 3, 6]]);
  });
  it('10 alliances', () => { expect(seedsOf(simulate(10), 3)).toEqual([[1, 1, 8], [2, 4, 5], [3, 2, 7], [4, 3, 6]]); });
  it('6 alliances: a bye into the semifinal keeps its seed', () => {
    const ms = simulate(6);
    expect(seedsOf(ms, 3)).toEqual([[2, 4, 5], [4, 3, 6]]);
    expect(seedsOf(ms, 4)).toEqual([[1, 1, 4], [2, 2, 3]]);
  });
  it('4 alliances', () => { expect(seedsOf(simulate(4), 4)).toEqual([[1, 1, 4], [2, 2, 3]]); });
  it('an upset carries the lower seed forward', () => {
    const ms = simulate(16, { results: { '6-2': ['lo'] } }); // seed 9 beats seed 8
    expect(seedsOf(ms, 3)[0]).toEqual([1, 1, 9]);
  });
  it('ghost bye cards know their seed', () => {
    const b = buildBracket(simulate(12))!;
    const seeds = b.ghosts.map((g) => { const s = b.nodes.find((n) => n.id === g.toNode)!.series; return g.slot === 0 ? s.seedA : s.seedB; }).sort();
    expect(seeds).toEqual([1, 2, 3, 4]);
  });
});

// Alliance i has strength -i, so a better seed is favored. Teams are named `${seed}A` and `${seed}B`.
const seedOf = (teams: string[]) => parseInt(teams[0]);
const byStrength = (a: string[], b: string[]) => 1 / (1 + Math.exp((seedOf(a) - seedOf(b)) / 4));
const even = () => 0.5;

describe('alliance title chances', () => {
  it('always add up to exactly 100.0', () => {
    for (const n of [16, 12, 10, 8, 6, 4]) for (const f of [byStrength, even]) for (const stop of [undefined, 6, 3, 4]) {
      const t = buildAlliances(simulate(n, { stopAfterRound: stop }), f);
      if (!t) continue;
      expect(Math.round(t.alliances.reduce((a, x) => a + x.titleChance, 0) * 10) / 10, `n=${n} stop=${stop}`).toBe(100);
    }
  });
  it('lists every alliance from seed 1 to N', () => {
    const t = buildAlliances(simulate(12), byStrength)!;
    expect(t.size).toBe(12); expect(t.alliances.map((a) => a.seed)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(t.alliances[0].teams).toEqual(['1A', '1B']);
  });
  it('equal alliances: 16 teams get 6.25% each, and with 12 the bye seeds get double the others', () => {
    const t16 = buildAlliances(simulate(16, { unplayed: true }), even)!; t16.alliances.forEach((a) => expect(a.titleChance).toBeCloseTo(6.3, 0));
    const t12 = buildAlliances(simulate(12, { unplayed: true }), even)!;
    const byes = t12.alliances.filter((a) => a.seed <= 4).map((a) => a.titleChance), rest = t12.alliances.filter((a) => a.seed > 4).map((a) => a.titleChance);
    byes.forEach((p) => expect(p).toBeCloseTo(12.5, 0)); rest.forEach((p) => expect(p).toBeCloseTo(6.3, 0));
  });
  it('a stronger alliance is more likely to win, and the best seed is the favorite', () => {
    const t = buildAlliances(simulate(16, { stopAfterRound: 6 }), byStrength)!;
    const top = [...t.alliances].sort((a, b) => b.titleChance - a.titleChance)[0];
    expect(top.seed).toBe(1); expect(t.alliances[0].titleChance).toBeGreaterThan(t.alliances[15].titleChance);
  });
  it('a finished bracket gives the champion 100% and everyone else 0%', () => {
    const t = buildAlliances(simulate(16), byStrength)!;
    expect(t.champion).toBe(1); expect(t.alliances[0].titleChance).toBe(100); expect(t.alliances[0].status).toBe('champion');
    expect(t.alliances.filter((a) => a.seed !== 1).every((a) => a.titleChance === 0 && a.status === 'eliminated')).toBe(true);
  });
  it('a lower seed that wins its way through is the champion', () => {
    const t = buildAlliances(simulate(8, { results: { '3-1': ['lo'], '4-1': ['lo'], '5-1': ['lo', 'lo'] } }), byStrength, { bestOfThreeFinal: true })!;
    expect(t.champion).not.toBe(1); expect(t.alliances.find((a) => a.seed === t.champion)!.titleChance).toBe(100);
  });
  it('eliminated alliances drop to 0% as soon as they lose, with the round they went out in', () => {
    const t = buildAlliances(simulate(16, { stopAfterRound: 6 }), byStrength)!;
    const loser = t.alliances.find((a) => a.seed === 16)!; // seed 1 beat seed 16
    expect(loser.status).toBe('eliminated'); expect(loser.outIn).toBe(6); expect(loser.titleChance).toBe(0);
    expect(t.alliances.find((a) => a.seed === 1)!.seriesWon).toBe(1);
  });
  it('series won and lost are counted', () => {
    const t = buildAlliances(simulate(8), byStrength)!;
    const one = t.alliances.find((a) => a.seed === 1)!, two = t.alliances.find((a) => a.seed === 2)!;
    expect(one.seriesWon).toBe(3); expect(one.seriesLost).toBe(0); expect(two.seriesWon).toBe(2); expect(two.seriesLost).toBe(1);
  });
  it('a series in progress starts from its current score (finals are best of three)', () => {
    const base = buildAlliances(simulate(4, { results: { '5-1': ['hi'] } }), byStrength, { bestOfThreeFinal: true })!;
    const fresh = buildAlliances(simulate(4, { stopAfterRound: 4 }), byStrength, { bestOfThreeFinal: true })!;
    expect(base.alliances.find((a) => a.seed === 1)!.titleChance).toBeGreaterThan(fresh.alliances.find((a) => a.seed === 1)!.titleChance);
    expect(base.finalWinsNeeded).toBe(2);
  });
  it('a best-of-three final changes the odds versus a single match', () => {
    const one = buildAlliances(simulate(4, { stopAfterRound: 4 }), byStrength, { bestOfThreeFinal: false })!;
    const three = buildAlliances(simulate(4, { stopAfterRound: 4 }), byStrength, { bestOfThreeFinal: true })!;
    expect(three.alliances[0].titleChance).toBeGreaterThan(one.alliances[0].titleChance); // the favorite gains from more matches
  });
  it('more than one real final match means best of three even if the event type says otherwise', () => {
    const t = buildAlliances(simulate(4, { results: { '5-1': ['hi', 'lo'] } }), byStrength, { bestOfThreeFinal: false })!;
    expect(t.finalWinsNeeded).toBe(2);
  });
  it('three ties in a row hand the series to red', () => {
    const t = buildAlliances(simulate(4, { results: { '5-1': ['tie', 'tie', 'tie'] } }), byStrength)!;
    expect(t.champion).toBe(1);
  });
  it('series win probability: single match, and best of three', () => {
    expect(seriesWinProbability(0.7, 0, 0, 1)).toBeCloseTo(0.7);
    expect(seriesWinProbability(0.7, 0, 0, 2)).toBeCloseTo(0.784, 3);
    expect(seriesWinProbability(0.7, 1, 0, 2)).toBeCloseTo(0.91, 3);
    expect(seriesWinProbability(0.7, 2, 0, 2)).toBe(1); expect(seriesWinProbability(0.7, 0, 2, 2)).toBe(0);
  });
  it('rounding to tenths keeps the total at exactly 100.0', () => {
    const r = roundToTenths([33.333, 33.333, 33.334]); expect(Math.round(r.reduce((a, b) => a + b, 0) * 10) / 10).toBe(100);
    const r2 = roundToTenths(Array.from({ length: 16 }, () => 6.25)); expect(Math.round(r2.reduce((a, b) => a + b, 0) * 10) / 10).toBe(100);
  });
  it('only Worlds-qualifying events and Worlds have a best-of-three final', () => {
    expect(hasBestOfThreeFinal({ level: 'World', name: 'VEX Worlds' })).toBe(true);
    expect(hasBestOfThreeFinal({ level: 'Regional', name: 'Texas Regional Championship' })).toBe(true);
    expect(hasBestOfThreeFinal({ level: 'Signature', name: 'Space City Signature Event' })).toBe(true);
    expect(hasBestOfThreeFinal({ level: 'State', name: 'State Championship' })).toBe(true);
    expect(hasBestOfThreeFinal({ level: 'Other', name: 'Fall Classic Tournament' })).toBe(false);
    expect(hasBestOfThreeFinal({ level: null, name: 'League Night 3' })).toBe(false);
  });
});

describe('playoff ties', () => {
  const T = (c: string) => ({ code: c, name: '', sitting: false, eloDelta: null, eloAfter: null });
  // one game of a final. `redIsA` says which alliance sits on the red side that game (sides can swap between games).
  const game = (n: number, rs: number, bs: number, redIsA = true): EventMatch => {
    const A = [T('1A'), T('1B')], B = [T('2A'), T('2B')];
    return { division: null, timeEstimated: false, id: `g${n}`, name: `F 1-${n}`, round: 5, instance: 1, matchnum: n, scheduled: null, field: null, scored: true,
      red: { score: rs, teams: redIsA ? A : B }, blue: { score: bs, teams: redIsA ? B : A } };
  };
  const series = (games: EventMatch[]) => buildBracket(games)!.nodes[0].series;

  it('a tie is counted as a tie, not as a win for either side', () => {
    const s = series([game(1, 50, 50), game(2, 60, 40)]);
    expect(s.ties).toBe(1); expect(s.a.wins).toBe(1); expect(s.b.wins).toBe(0); expect(s.winner).toBe('a'); expect(s.autoRed).toBeNull();
  });
  it('three ties in a row give the win to the red alliance of the third tie', () => {
    const s = series([game(1, 50, 50), game(2, 50, 50), game(3, 50, 50)]);
    expect(s.ties).toBe(3); expect(s.winner).toBe('a'); expect(s.autoRed).toEqual({ alliance: 'a', match: 'F 1-3' });
  });
  it('...and it is the alliance that was red in that third game, even when the sides swapped', () => {
    const s = series([game(1, 50, 50, true), game(2, 50, 50, false), game(3, 50, 50, false)]); // alliance B is red in game 3
    expect(s.winner).toBe('b'); expect(s.autoRed!.alliance).toBe('b');
  });
  it('two ties are not enough', () => {
    const s = series([game(1, 50, 50), game(2, 50, 50), game(3, 30, 70)]);
    expect(s.autoRed).toBeNull(); expect(s.winner).toBe('b'); expect(s.ties).toBe(2);
  });
  it('ties that are not in a row do not trigger the rule', () => {
    const s = series([game(1, 50, 50), game(2, 50, 50), game(3, 80, 20), game(4, 50, 50), game(5, 60, 40)]);
    expect(s.autoRed).toBeNull(); expect(s.ties).toBe(3); expect(s.winner).toBe('a');
  });
  it('keeps every match of the series, in order, so a click can list them all', () => {
    const s = series([game(2, 60, 40), game(1, 50, 50)]);
    expect(s.matches.map((m) => m.name)).toEqual(['F 1-1', 'F 1-2']); expect(s.games).toBe(2);
  });
  it('a single-match slot has one match and no tie', () => { const s = series([game(1, 80, 20)]); expect(s.games).toBe(1); expect(s.ties).toBe(0); });
});
