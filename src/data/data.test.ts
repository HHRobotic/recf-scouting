import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { toSolo, toTeam, toEvent } from './adapters';
import { buildCore, searchTeams, rankLine, naturalCompare } from './derive';
import { phi, predict } from './predict';

const parse = (f: string) => Papa.parse<Record<string, string>>(readFileSync(`tests/fixtures/${f}`, 'utf8'), { header: true, skipEmptyLines: true, transformHeader: (h) => h.replace(/^\uFEFF/, '').trim() }).data;
const teams = parse('ratings.csv').map(toTeam);
const solo = parse('solo_scores.csv').map(toSolo);
const core = buildCore(teams, solo);

describe('adapters', () => {
  it('reads the real CSVs', () => { expect(teams.length).toBe(1235); expect(solo.length).toBe(885); });
  it('treats blanks as null, never 0', () => {
    const noSolo = teams.find((t) => t.score == null)!;
    expect(noSolo.score).toBeNull(); expect(noSolo.valueSolo).toBeNull();
  });
  it('marks provisional teams from ts_rank', () => {
    const prov = teams.filter((t) => t.provisional);
    expect(prov.length).toBeGreaterThan(40); expect(prov.every((t) => t.tsRank == null)).toBe(true);
  });
  it('flags test events', () => { expect(toEvent({ id: 1, name: "Diana's Test event" }).isTest).toBe(true); expect(toEvent({ id: 2, name: 'Space City Signature' }).isTest).toBe(false); });
});
describe('derive', () => {
  it('uses backend ts_rank as the overall rank', () => { const t = core.byCode.get('1412J')!; expect(core.overall('ts').get('1412J')).toBe(t.tsRank); });
  it('computes region rank among ranked teams', () => { const r = rankLine(core, core.byCode.get('1412J')!, 'ts'); expect(r.region).toBeGreaterThanOrEqual(1); expect(r.overall).toBe(3); });
  it('finds teams by number prefix first', () => { expect(searchTeams(core, '1412')[0].team).toMatch(/^1412/); });
  it('sorts team numbers naturally', () => { expect(['79546B', '1067X'].sort(naturalCompare)[0]).toBe('1067X'); });
  it('solo ties share ranks', () => { const c = new Map<number, number>(); solo.forEach((s) => c.set(s.rank, (c.get(s.rank) ?? 0) + 1)); expect([...c.values()].some((n) => n > 1)).toBe(true); });
});
describe('predictor', () => {
  it('phi is a normal CDF', () => { expect(phi(0)).toBeCloseTo(0.5, 5); expect(phi(1.96)).toBeCloseTo(0.975, 3); });
  it('favors the stronger alliance and is symmetric', () => {
    const a = [core.byCode.get('1412J')!, core.byCode.get('10278A')!];
    const b = teams.filter((t) => !t.provisional).slice(-2);
    const p = predict(a, b)!, q = predict(b, a)!;
    expect(p.red).toBeGreaterThan(0.5); expect(p.red + q.red).toBeCloseTo(1, 5);
  });
  it('same teams on both sides is a coin flip', () => { const a = [core.byCode.get('1412J')!]; expect(predict(a, a)!.red).toBeCloseTo(0.5, 5); expect(predict(a, a)!.duplicate).toBe(true); });
  it('confidence follows the fewest matches', () => { const low = teams.find((t) => t.matches < 10 && t.rating != null && t.tsMu != null)!; expect(predict([low], [core.byCode.get('1412J')!])!.confidence).toBe('Low'); });
});

import { similarTeams, breakdownDistance, confidenceLevel } from './derive';
import { eloChanges, kFactor, scoreEstimate } from './predict';

describe('similar teams', () => {
  const t = core.byCode.get('1412J')!;
  it('are ranked by closeness of the four rating parts, not just the total', () => {
    const sim = similarTeams(core, t, 5);
    expect(sim).toHaveLength(5);
    const d = sim.map((s) => breakdownDistance(t, s.team));
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(sim.every((s) => s.team !== t && !s.team.provisional)).toBe(true);
  });
  it('can be limited to the team\u2019s region', () => {
    const sim = similarTeams(core, t, 5, t.region);
    expect(sim.length).toBeGreaterThan(0);
    expect(sim.every((s) => s.team.region === t.region)).toBe(true);
  });
  it('a missing part counts as a gap, so a team with no solo score is not a close match to one with a high score', () => {
    const noSolo = teams.find((x) => x.valueSolo == null && x.valueElo != null && !x.provisional)!;
    const withSolo = teams.find((x) => x.valueSolo != null && Math.abs((x.valueElo ?? 0) - (noSolo.valueElo ?? 0)) < 3)!;
    expect(breakdownDistance(noSolo, withSolo)).toBeGreaterThanOrEqual(12);
  });
  it('confidence reads Low, Medium or High', () => { expect(['Low', 'Medium', 'High']).toContain(confidenceLevel(t)); });
});

describe('predictor extras', () => {
  const a = [core.byCode.get('1412J')!, core.byCode.get('10278A')!], b = [core.byCode.get('21510R')!, core.byCode.get('22603B')!];
  it('K factor matches recf_elo.py', () => { expect(kFactor(0)).toBe(40); expect(kFactor(30)).toBe(16); expect(kFactor(15)).toBe(28); });
  it('the win range contains the headline number and stays inside 1..99', () => {
    const p = predict(a, b)!, pr = Math.round(p.red * 100);
    expect(p.range.lo).toBeLessThanOrEqual(pr); expect(p.range.hi).toBeGreaterThanOrEqual(pr);
    expect(p.range.lo).toBeGreaterThanOrEqual(1); expect(p.range.hi).toBeLessThanOrEqual(99);
  });
  it('Elo changes: a win never lowers a rating, a loss never raises one, and a favorite gains less for the same win', () => {
    const est = scoreEstimate(a, b)!;
    const ch = eloChanges(a, b, est)!;
    for (const c of ch) { const win = c.side === 'red' ? c.ifRedWins : c.ifBlueWins, lose = c.side === 'red' ? c.ifBlueWins : c.ifRedWins; expect(win).toBeGreaterThanOrEqual(0); expect(lose).toBeLessThanOrEqual(0); expect(Math.abs(win)).toBeLessThanOrEqual(32); }
    const e = predict(a, b)!.eloOnly!;
    const favSide = e > 0.5 ? 'red' : 'blue';
    const fav = ch.find((c) => c.side === favSide)!, dog = ch.find((c) => c.side !== favSide && c.team.matches === fav.team.matches) ?? ch.find((c) => c.side !== favSide)!;
    const gain = (c: typeof fav) => (c.side === 'red' ? c.ifRedWins : c.ifBlueWins);
    expect(gain(dog) / kFactor(dog.team.matches)).toBeGreaterThanOrEqual(gain(fav) / kFactor(fav.team.matches));
  });
  it('score estimate needs OPR and DPR for everyone, and is non-negative', () => {
    const est = scoreEstimate(a, b)!; expect(est.red).toBeGreaterThan(0); expect(est.blue).toBeGreaterThan(0);
    const missing = { ...a[0], oprAvg: null } as typeof a[0];
    expect(scoreEstimate([missing, a[1]], b)).toBeNull();
  });
});

describe('predictor sign rule', () => {
  it('a narrow win by a heavy favorite is worth zero, never negative', () => {
    const strong = { ...core.byCode.get('1412J')!, matches: 40 }, weak = { ...core.byCode.get('10278A')!, matches: 40, rating: 900 };
    const ch = eloChanges([strong], [weak], { red: 51, blue: 50 })!;
    const fav = ch.find((c) => c.side === 'red')!, dog = ch.find((c) => c.side === 'blue')!;
    expect(fav.ifRedWins).toBeGreaterThanOrEqual(0); expect(dog.ifRedWins).toBeLessThanOrEqual(0);
  });
});
