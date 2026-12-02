import { describe, expect, it } from 'vitest';
import { summarize } from './gameStats';
import { buildCore } from './derive';
import type { EventDetail, EventMatch, SoloRow, Team } from './types';

const team = (code: string, value: number | null, grade: 'High School' | 'Middle School' | null = 'High School'): Team => ({
  team: code, name: '', organization: null, region: 'R', grade, value, valueElo: null, valueTs: null, valueCcwm: null, valueSolo: null, eloRank: null, rating: null, adjRating: null,
  matches: 10, wins: 0, losses: 0, ties: 0, events: 1, component: null, mainComponent: true, ranked: true, tsRank: 1, tsRating: null, tsMu: null, tsSigma: null, ccwmRank: null,
  ccwmAvg: null, oprAvg: null, dprAvg: null, score: null, coding: null, driving: null, lastMatchAt: null, winPct: null, provisional: false,
});
const core = buildCore([team('A', 90), team('B', 80), team('C', 70), team('D', 60), team('E', 50, 'Middle School'), team('F', 40, 'Middle School'), team('G', null)], [] as SoloRow[]);
const T = (c: string) => ({ code: c, name: '', sitting: false, eloDelta: null, eloAfter: null });
let id = 0;
const M = (round: number, inst: number, red: string[], rs: number, blue: string[], bs: number, scored = true): EventMatch => ({
  division: null, timeEstimated: false, id: String(++id), name: `M${id}`, round, instance: inst, matchnum: 1, scheduled: null, field: null, scored,
  red: { score: scored ? rs : null, teams: red.map(T) }, blue: { score: scored ? bs : null, teams: blue.map(T) },
});
const ev = (matchList: EventMatch[], idv = '1'): EventDetail => ({ id: idv, name: `Event ${idv}`, matchList } as unknown as EventDetail);

describe('game stats', () => {
  const files = [ev([
    M(2, 1, ['A', 'B'], 60, ['C', 'D'], 40),   // qual, red wins, total 100, rating sum 300
    M(2, 1, ['A', 'C'], 30, ['B', 'D'], 30),   // qual tie, total 60
    M(3, 1, ['A', 'B'], 50, ['C', 'D'], 70),   // playoff QF: blue (lower seed) wins = upset, total 120
    M(3, 2, ['A', 'C'], 80, ['B', 'D'], 20),   // playoff QF: red wins, total 100
    M(2, 1, ['A', 'B'], 99, ['C', 'D'], 99, false), // unscored: ignored
  ])];
  const s = summarize(files, core);
  it('counts only scored matches', () => { expect(s.matches).toBe(4); expect(s.events).toBe(1); });
  it('average scored points', () => {
    expect(s.avgAlliance).toBeCloseTo((60 + 40 + 30 + 30 + 50 + 70 + 80 + 20) / 8);
    expect(s.avgTotal).toBeCloseTo((100 + 60 + 120 + 100) / 4);
    expect(s.avgWinning).toBeCloseTo((60 + 70 + 80) / 3); expect(s.avgLosing).toBeCloseTo((40 + 50 + 20) / 3);
    expect(s.avgMargin).toBeCloseTo((20 + 20 + 60) / 3); expect(s.ties).toBe(1);
  });
  it('qualification and playoffs are split', () => {
    expect(s.quals).toMatchObject({ matches: 2, red: 1, blue: 0, tie: 1 });
    expect(s.playoffs.matches).toBe(2);
  });
  it('a blue win in the playoffs is an upset (blue is the lower seed)', () => {
    expect(s.playoffs.decided).toBe(2); expect(s.playoffs.upsets).toBe(1);
    expect(s.playoffs.byRound).toEqual([{ round: 3, matches: 2, upsets: 1 }]);
  });
  it('ties are left out of the upset rate', () => {
    const t = summarize([ev([M(3, 1, ['A'], 50, ['B'], 50), M(3, 2, ['A'], 10, ['B'], 90)])], core);
    expect(t.playoffs.decided).toBe(1); expect(t.playoffs.upsets).toBe(1); expect(t.playoffs.ties).toBe(1);
  });
  it('series-level upsets use the first match: red there is the better seed', () => {
    const t = summarize([ev([M(3, 1, ['A', 'B'], 10, ['C', 'D'], 90), M(3, 2, ['A', 'C'], 90, ['B', 'D'], 10)])], core);
    expect(t.playoffs.seriesDecided).toBe(2); expect(t.playoffs.seriesUpsets).toBe(1);
  });
  it('top 3 most competitive matches by the sum of Team Rating, highest first', () => {
    const t = summarize([ev([M(2, 1, ['A', 'B'], 1, ['C', 'D'], 2), M(2, 1, ['C', 'D'], 1, ['E', 'F'], 2), M(2, 1, ['A', 'C'], 1, ['B', 'E'], 2), M(2, 1, ['A', 'B'], 5, ['C', 'E'], 5)])], core);
    expect(t.top.competitive.map((m) => m.ratingSum)).toEqual([300, 290, 290]);
  });
  it('matches with an unrated team are skipped for the competitive list only', () => {
    const t = summarize([ev([M(2, 1, ['A', 'G'], 99, ['B', 'C'], 98)])], core);
    expect(t.top.competitive).toHaveLength(0); expect(t.top.totalScore).toHaveLength(1);
  });
  it('top scores: highest single alliance and highest total are separate lists', () => {
    const t = summarize([ev([M(2, 1, ['A'], 150, ['B'], 5), M(2, 1, ['C'], 90, ['D'], 90), M(2, 1, ['A'], 20, ['B'], 10), M(2, 1, ['A'], 100, ['B'], 99)])], core);
    expect(t.top.singleScore.map((x) => [x.score, x.alliance])).toEqual([[150, 'red'], [100, 'red'], [99, 'blue']]);
    expect(t.top.totalScore.map((m) => m.total)).toEqual([199, 180, 155]);
  });
  it('a grade filter keeps only matches where every team has that grade', () => {
    const f = [ev([M(2, 1, ['A', 'B'], 1, ['C', 'D'], 2), M(2, 1, ['E', 'F'], 1, ['E', 'F'], 2), M(2, 1, ['A', 'E'], 1, ['B', 'F'], 2)])];
    expect(summarize(f, core, { grade: 'High School' }).matches).toBe(1);
    expect(summarize(f, core, { grade: 'Middle School' }).matches).toBe(1);
    expect(summarize(f, core).matches).toBe(3);
  });
  it('an empty set is handled', () => { const e = summarize([], core); expect(e.matches).toBe(0); expect(e.avgAlliance).toBeNull(); expect(e.top.competitive).toEqual([]); });
});
