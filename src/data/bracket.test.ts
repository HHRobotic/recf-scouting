import { describe, expect, it } from 'vitest';
import { buildBracket } from './bracket';
import type { EventMatch } from './types';

/** Simulate a single-elimination bracket for N alliances (seeded 1..N, higher seed always wins). */
function simulate(n: number, bestOf = 1): EventMatch[] {
  const alliance = (s: number) => [`${s}A`, `${s}B`];
  const out: EventMatch[] = [];
  const mk = (round: number, instance: number, a: number, b: number, game = 1): EventMatch => {
    const aWins = a < b;
    const side = (seed: number, win: boolean) => ({ score: win ? 80 : 40, teams: alliance(seed).map((code) => ({ code, name: '', sitting: false, eloDelta: null, eloAfter: null })) });
    return { division: null, id: `${round}-${instance}-${game}`, name: '', round, instance, matchnum: game, scheduled: null, field: null, scored: true, red: side(a, aWins), blue: side(b, !aWins) };
  };
  const push = (round: number, instance: number, a: number, b: number) => { for (let g = 1; g <= bestOf; g++) out.push(mk(round, instance, a, b, g)); };
  // slots in bracket order for 16 and 8 alliances
  let slots: [number, number][] = n > 8 ? [[1, 16], [8, 9], [5, 12], [4, 13], [3, 14], [6, 11], [7, 10], [2, 15]] : n > 4 ? [[1, 8], [4, 5], [3, 6], [2, 7]] : [[1, 4], [2, 3]];
  let round = n > 8 ? 6 : n > 4 ? 3 : 4;
  let cur: number[] = [];
  let inst = 1;
  for (const [a, b] of slots) {
    if (a <= n && b <= n) { push(round, inst++, a, b); cur.push(Math.min(a, b)); } else cur.push(a <= n ? a : b);
  }
  const next = (r: number) => (r === 6 ? 3 : r === 3 ? 4 : 5);
  while (cur.length > 1) {
    round = next(round);
    const nxt: number[] = [];
    for (let i = 0; i < cur.length; i += 2) { push(round, i / 2 + 1, cur[i], cur[i + 1]); nxt.push(Math.min(cur[i], cur[i + 1])); }
    cur = nxt;
  }
  return out;
}

describe('bracket builder', () => {
  it('16 alliances: R16, QF, SF, Final with no byes', () => {
    const b = buildBracket(simulate(16))!;
    expect(b.columns).toEqual([6, 3, 4, 5]);
    expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(8);
    expect(b.ghosts).toHaveLength(0);
    expect(b.nodes).toHaveLength(15);
    expect(b.nodes.filter((n) => n.col === 3 && n.series.winner === 'a')).toHaveLength(1);
  });
  it('12 alliances: half of R16 is missing, top 4 seeds get byes', () => {
    const b = buildBracket(simulate(12))!;
    expect(b.columns).toEqual([6, 3, 4, 5]);
    expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(4);
    expect(b.ghosts).toHaveLength(4);
    expect(b.ghosts.map((g) => g.teams[0]).sort()).toEqual(['1A', '2A', '3A', '4A']);
  });
  it('8 alliances: quarterfinals only, no ghosts', () => {
    const b = buildBracket(simulate(8))!;
    expect(b.columns).toEqual([3, 4, 5]);
    expect(b.ghosts).toHaveLength(0);
  });
  it('10 alliances: an in-between bracket gets 2 R16 matches and 6 byes', () => {
    const b = buildBracket(simulate(10))!;
    expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(2);
    expect(b.ghosts).toHaveLength(6);
  });
  it('6 alliances in an 8 slot bracket: seeds 1 and 2 skip the quarterfinals', () => {
    const b = buildBracket(simulate(6))!;
    expect(b.columns).toEqual([3, 4, 5]);
    expect(b.nodes.filter((n) => n.col === 0)).toHaveLength(2);
    expect(b.ghosts.map((g) => g.teams[0]).sort()).toEqual(['1A', '2A']);
  });
  it('best-of-3 series: winner is decided by games won', () => {
    const b = buildBracket(simulate(8, 3))!;
    const final = b.nodes.find((n) => n.col === 2)!;
    expect(final.series.games).toBe(3);
    expect(final.series.a.wins + final.series.b.wins).toBe(3);
    expect(final.series.winner).not.toBeNull();
  });
  it('each winner is linked to the match it came from, and the final sits between its feeders', () => {
    const b = buildBracket(simulate(16))!;
    const final = b.nodes.find((n) => n.col === 3)!;
    expect(final.from.every(Boolean)).toBe(true);
    const feeders = final.from.map((id) => b.nodes.find((n) => n.id === id)!);
    expect(final.row).toBeCloseTo((feeders[0].row + feeders[1].row) / 2, 5);
  });
  it('rows never collide inside a column', () => {
    for (const n of [16, 12, 10, 8, 6, 4]) {
      const b = buildBracket(simulate(n))!;
      for (const col of b.columns.keys()) {
        const rows = [...b.nodes.filter((x) => x.col === col).map((x) => x.row), ...b.ghosts.filter((g) => g.col === col).map((g) => g.row)];
        expect(new Set(rows).size, `alliances=${n} col=${col}`).toBe(rows.length);
      }
    }
  });
  it('returns null when there are no playoff matches', () => { expect(buildBracket([])).toBeNull(); });
  it('a bracket that is still in progress draws unplayed matches without a winner', () => {
    const ms = simulate(8).filter((m) => m.round !== 5).map((m) => m);
    const b = buildBracket(ms)!;
    expect(b.columns).toEqual([3, 4]);
    const sf = simulate(8).find((m) => m.round === 4)!;
    sf.scored = false; sf.red.score = null; sf.blue.score = null;
    expect(buildBracket([sf])!.nodes[0].series.winner).toBeNull();
  });
});
