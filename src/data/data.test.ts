import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { toSolo, toTeam, toEvent } from './adapters';
import { buildCore, searchTeams, rankLine, naturalCompare } from './derive';
import { phi, predict } from './predict';

const parse = (f: string) => Papa.parse<Record<string, string>>(readFileSync(`public/data/${f}`, 'utf8'), { header: true, skipEmptyLines: true, transformHeader: (h) => h.replace(/^\uFEFF/, '').trim() }).data;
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
