import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { toEventDetail } from './adapters';
import { EVENT_FORM_HALF_MATCHES, EVENT_FORM_MAX_WEIGHT, FormTracker, backtestMatches, blendWithEvent, eloChance, lookBackAlliances, orderMatches, summarizeCalls } from './eventModel';
import type { EventMatch } from './types';

const raw = (p: string) => JSON.parse(readFileSync(`tests/fixtures/backend/v1/${p}`, 'utf8'));
const ev = () => toEventDetail(raw('events/9001.json'));

const T = (c: string, sitting = false) => ({ code: c, name: '', sitting, eloDelta: null, eloAfter: null });
let id = 0;
const M = (red: string[], rs: number, blue: string[], bs: number, o: { sitting?: string[] } = {}): EventMatch => ({
  division: null, timeEstimated: false, id: String(++id), name: `Q${id}`, round: 2, instance: 1, matchnum: id, scheduled: null, field: null, scored: true,
  red: { score: rs, teams: red.map((c) => T(c, o.sitting?.includes(c))) }, blue: { score: bs, teams: blue.map((c) => T(c, o.sitting?.includes(c))) },
});

describe('event form', () => {
  it('a team\u2019s form is its average margin at the event', () => {
    const t = new FormTracker();
    t.add(M(['A', 'B'], 60, ['C', 'D'], 40)); // +20 for A, B; -20 for C, D
    t.add(M(['A', 'C'], 30, ['B', 'D'], 50)); // -20 for A, C; +20 for B, D
    expect(t.form('A')).toEqual({ n: 2, margin: 0 }); expect(t.form('B')).toEqual({ n: 2, margin: 20 });
    expect(t.form('C')).toEqual({ n: 2, margin: -20 }); expect(t.form('Z')).toBeUndefined();
  });
  it('a surrogate match does not count for the surrogate team', () => {
    const t = new FormTracker(); t.add(M(['A', 'S'], 60, ['C', 'D'], 40, { sitting: ['S'] }));
    expect(t.form('S')).toBeUndefined(); expect(t.form('A')!.n).toBe(1);
  });
  it('unscored matches are ignored', () => { const t = new FormTracker(); const m = M(['A'], 1, ['B'], 0); m.scored = false; t.add(m); expect(t.form('A')).toBeUndefined(); });
  it('match order follows the competition, with the Round of 16 before the quarterfinals', () => {
    const mk = (round: number, instance: number): EventMatch => ({ ...M(['A'], 1, ['B'], 0), round, instance, matchnum: 1 });
    expect(orderMatches([mk(5, 1), mk(3, 1), mk(6, 2), mk(2, 1)]).map((m) => m.round)).toEqual([2, 6, 3, 5]);
  });
});

describe('blending event results into a prediction', () => {
  const played = (n: number) => { const t = new FormTracker(); for (let i = 0; i < n; i++) t.add(M(['A', 'B'], 90, ['C', 'D'], 30)); return t; };
  it('with no event results the prediction is the long-run one', () => {
    const b = blendWithEvent(0.4, ['A', 'B'], ['C', 'D'], new FormTracker()); expect(b.p).toBe(0.4); expect(b.weight).toBe(0); expect(b.pEvent).toBeNull();
  });
  it('event results carry more weight as matches are played, up to a cap', () => {
    const w = [1, 3, 6, 12, 60].map((n) => blendWithEvent(0.5, ['A', 'B'], ['C', 'D'], played(n)).weight);
    expect(w).toEqual([...w].sort((a, b) => a - b));
    expect(blendWithEvent(0.5, ['A', 'B'], ['C', 'D'], played(EVENT_FORM_HALF_MATCHES)).weight).toBeCloseTo(0.5);
    expect(w[4]).toBe(EVENT_FORM_MAX_WEIGHT);
  });
  it('a team much better at this event than its rating says pulls the prediction toward it', () => {
    // long-run says red is a 30% underdog, but red has been winning big here
    const lo = blendWithEvent(0.3, ['A', 'B'], ['C', 'D'], played(8));
    expect(lo.p).toBeGreaterThan(0.3); expect(lo.pEvent!).toBeGreaterThan(0.9);
    // and the reverse
    const hi = blendWithEvent(0.7, ['C', 'D'], ['A', 'B'], played(8));
    expect(hi.p).toBeLessThan(0.7);
  });
  it('is symmetric: swapping the sides flips the chance', () => {
    const t = played(5), a = blendWithEvent(0.35, ['A', 'B'], ['C', 'D'], t), b = blendWithEvent(0.65, ['C', 'D'], ['A', 'B'], t);
    expect(a.p + b.p).toBeCloseTo(1, 6);
  });
  it('a team with no results at this event means no event adjustment', () => { expect(blendWithEvent(0.4, ['A', 'Z'], ['C', 'D'], played(5)).weight).toBe(0); });
  it('Elo win chance', () => { expect(eloChance([1500], [1500])).toBeCloseTo(0.5); expect(eloChance([1700], [1500])).toBeCloseTo(0.76, 2); });
});

describe('looking back at a completed event', () => {
  const e = ev();
  const calls = backtestMatches(e);
  it('calls every scored match that has pre-match Elo', () => { expect(calls.length).toBe(e.matchList.filter((m) => m.scored).length); });
  it('the first match is called from Elo alone, because no event results exist yet', () => {
    const first = calls[0]; expect(first.weight).toBe(0); expect(first.p).toBeCloseTo(first.pLong, 9);
  });
  it('later calls use the event results', () => { expect(calls.some((c) => c.weight > 0.3)).toBe(true); expect(calls.some((c) => c.pEvent != null)).toBe(true); });
  it('never peeks: changing the last match\u2019s result leaves every earlier call unchanged', () => {
    const base = backtestMatches(e);
    const ordered = orderMatches(e.matchList).filter((m) => m.scored);
    const last = ordered[ordered.length - 1];
    const e2 = ev(); const lm = e2.matchList.find((m) => m.id === last.id)!; lm.red.score = 0; lm.blue.score = 200;
    const changed = backtestMatches(e2);
    base.slice(0, -1).forEach((c, i) => { expect(changed[i].p).toBeCloseTo(c.p, 12); expect(changed[i].pLong).toBeCloseTo(c.pLong, 12); });
    expect(changed[changed.length - 1].winner).toBe('blue'); // only the result of that very match moved
  });
  it('uses the Elo going INTO each match, not today\u2019s rating', () => {
    const e2 = ev(); const m = orderMatches(e2.matchList).find((x) => x.scored)!; m.red.teams.forEach((t) => { t.eloBefore = 2400; });
    expect(backtestMatches(e2)[0].pLong).toBeGreaterThan(backtestMatches(e)[0].pLong);
  });
  it('accuracy tallies add up and stay in range', () => {
    const a = summarizeCalls(calls);
    expect(a.all.n).toBe(a.decided); expect(a.all.correct).toBeLessThanOrEqual(a.all.n);
    expect(a.quals.n + a.playoffs.n).toBe(a.all.n); expect(a.quals.correct + a.playoffs.correct).toBe(a.all.correct);
    expect(a.confident.n).toBeLessThanOrEqual(a.all.n);
    expect(a.brier!).toBeGreaterThanOrEqual(0); expect(a.brier!).toBeLessThanOrEqual(1);
    expect(a.allLong.n).toBe(a.all.n); // Elo alone is scored on the same matches, so the two can be compared
  });
  it('a tie is not counted as a right or wrong call', () => {
    const e2 = ev(); const m = e2.matchList.find((x) => x.scored)!; m.red.score = 50; m.blue.score = 50;
    const a = summarizeCalls(backtestMatches(e2)); expect(a.ties).toBe(1); expect(a.all.n).toBe(a.decided);
  });
});

describe('looking back at the alliances', () => {
  const e = ev();
  const lb = lookBackAlliances(e, true)!;
  it('lists every alliance with a pre-playoff chance that sums to 100.0', () => {
    expect(lb.rows).toHaveLength(12);
    expect(Math.round(lb.rows.reduce((a, r) => a + r.predictedChance, 0) * 10) / 10).toBe(100);
  });
  it('knows who really won, and what the model gave them', () => {
    expect(lb.complete).toBe(true); expect(lb.champion).not.toBeNull();
    expect(lb.rows.filter((r) => r.finish === 'Champion')).toHaveLength(1);
    expect(lb.champion!.rank).toBeGreaterThanOrEqual(1); expect(lb.champion!.rank).toBeLessThanOrEqual(12);
  });
  it('the expected series wins add up to the number of real series (11 for 12 alliances)', () => {
    expect(lb.rows.reduce((a, r) => a + r.expectedWins, 0)).toBeCloseTo(11, 6);
  });
  it('series won are real: they add up too', () => { expect(lb.rows.reduce((a, r) => a + r.actualWins, 0)).toBe(11); });
  it('favorites tally and average miss are sensible', () => {
    expect(lb.favorites.n).toBe(11); expect(lb.favorites.correct).toBeLessThanOrEqual(11);
    expect(lb.missRounds!).toBeGreaterThanOrEqual(0); expect(lb.missRounds!).toBeLessThan(3);
  });
  it('the pre-playoff prediction does not depend on how the playoffs went', () => {
    // Keep every winner, but change every margin. The prediction was made before any of it, so nothing may move.
    const e2 = ev();
    e2.matchList.filter((m) => m.round > 2 && m.red.score != null && m.blue.score != null).forEach((m) => {
      if (m.red.score! > m.blue.score!) { m.red.score = 100; m.blue.score = 1; } else if (m.blue.score! > m.red.score!) { m.red.score = 1; m.blue.score = 100; }
    });
    const lb2 = lookBackAlliances(e2, true)!;
    lb.rows.forEach((r, i) => { expect(lb2.rows[i].predictedChance).toBeCloseTo(r.predictedChance, 9); expect(lb2.rows[i].expectedWins).toBeCloseTo(r.expectedWins, 9); });
  });
  it('returns null when there are no playoffs', () => { const e2 = ev(); e2.matchList = e2.matchList.filter((m) => m.round === 2); expect(lookBackAlliances(e2, false)).toBeNull(); });
});
