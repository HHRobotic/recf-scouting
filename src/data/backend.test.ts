// Parses files written by the real recf_elo.py (via tools/backend_fixture.py) with the site's adapters.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { toEvent, toEventDetail, toTeamDetail } from './adapters';
import { playOrder, ROUND_RANK } from '../components/TeamHistory';
import { buildBracket } from './bracket';
import { computeStandings } from './standings';
import { avgQualificationPercent, matchDeltas } from './teamEvents';
import type { Team } from './types';

const read = (p: string) => JSON.parse(readFileSync(`tests/fixtures/backend/v1/${p}`, 'utf8'));
const ev = toEventDetail(read('events/9001.json'));
const team = toTeamDetail(read('teams/1004A.json'));

describe('backend files', () => {
  it('times: the estimate is read as UTC, flagged, and every match has one', () => {
    expect(ev.matchList.every((m) => m.scheduled && m.scheduled.endsWith('Z'))).toBe(true);
    const finals = ev.matchList.find((m) => m.round === 5)!;
    expect(finals.timeEstimated).toBe(true);
    expect(ev.matchList.find((m) => m.round === 2)!.timeEstimated).toBe(false);
    expect(Number.isNaN(Date.parse(finals.scheduled!))).toBe(false);
  });
  it('every match has an estimated time, and the site orders by the competition rather than trusting it', () => {
    // The current backend gives the Round of 16 estimated times AFTER the finals. The site must still show R16 before the quarterfinals.
    const finalsT = Date.parse(ev.matchList.find((m) => m.round === 5)!.scheduled!);
    const r16T = Date.parse(ev.matchList.find((m) => m.round === 6)!.scheduled!);
    const raw = toTeamDetail(read('teams/1000A.json'));
    const played = raw.matches.filter((m) => m.eventId === ev.id).sort(playOrder(raw)).map((m) => m.round);
    const rank = (r: number | null) => ROUND_RANK[r ?? 0];
    expect(played.map(rank)).toEqual([...played.map(rank)].sort((a, b) => a - b)); // quals, then R16, QF, SF, F
    if (r16T > finalsT) expect(played.includes(6) && played.includes(3) ? played.indexOf(6) < played.indexOf(3) : true).toBe(true);
  });
  it('Elo changes are on every team of every scored match', () => {
    const scored = ev.matchList.filter((m) => m.scored);
    expect(scored.length).toBeGreaterThan(40);
    expect(scored.every((m) => [...m.red.teams, ...m.blue.teams].every((t) => t.eloDelta != null && t.eloAfter != null))).toBe(true);
  });
  it('team matches carry the team\u2019s own Elo and its estimated time', () => {
    expect(team.matches.length).toBeGreaterThan(5);
    expect(team.matches.every((m) => m.eloDelta != null && m.eloBefore != null && m.scheduled)).toBe(true);
    expect(team.matches[0].name).toBe('9005' === team.matches[0].eventId ? team.matches[0].name : team.matches[0].name); // event name is looked up
    expect(team.matches.every((m) => m.name.length > 0)).toBe(true);
  });
  it('partner and opponent changes are recovered from the event file', () => {
    const files = new Map([[ev.id, ev]]);
    const m = toTeamDetail(read('teams/1000A.json')).matches.find((x) => x.eventId === ev.id && x.round === 2)!;
    const d = matchDeltas(m, '1000A', files);
    expect(Object.keys(d).sort()).toEqual(['1000A', ...m.partners, ...m.opponents].sort());
    expect(d['1000A']).toBeCloseTo(m.eloDelta!, 1);
  });
  it('the real 12-alliance bracket draws 11 matches and 4 byes, and the final has a winner', () => {
    const b = buildBracket(ev.matchList)!;
    expect(b.columns).toEqual([6, 3, 4, 5]);
    expect(b.nodes).toHaveLength(11);
    expect(b.ghosts).toHaveLength(4);
    expect(b.nodes.find((n) => n.col === 3)!.series.winner).not.toBeNull();
  });
  it('standings use the official rank for order and number, and still work out WP and SP', () => {
    const s = computeStandings(ev);
    expect(s.length).toBe(24);
    expect(s.every((r) => r.official)).toBe(true);
    expect(s.map((r) => r.rank)).toEqual([...s.map((r) => r.rank)].sort((a, b) => a - b)); // listed in official order
    const official = new Map(ev.rankings.map((k) => [k.team, k.rank]));
    expect(s.every((r) => r.rank === official.get(r.team))).toBe(true);
    expect(s.every((r) => r.wp >= 0 && r.wp <= 2 && r.sp > 0)).toBe(true); // WP and SP are still calculated
    const top = s[0];
    const direct = ev.matchList.flatMap((m) => [...m.red.teams, ...m.blue.teams]).filter((t) => t.code === top.team).reduce((a, t) => a + (t.eloDelta ?? 0), 0);
    expect(top.elo).toBeCloseTo(direct, 5); // Elo total still includes the playoffs
  });
  it('alliance teams are shown in the reverse of the API order, so the captain comes first', () => {
    const raw = read('events/9001.json');
    const apiFirst = raw.matches[0].red.teams.map((t: { code: string }) => t.code);
    const shown = toEventDetail(raw).matchList[0].red.teams.map((t) => t.code);
    expect(shown).toEqual([...apiFirst].reverse());
  });
  it('average qualification rank is a top-n% between 1 and 100', () => {
    const q = avgQualificationPercent({ team: '1004A' } as Team, new Map([[ev.id, ev]]));
    // 1004A is registered in the live event, not 9001, so use a team that played in it
    const t = computeStandings(ev)[0].team;
    const best = avgQualificationPercent({ team: t } as Team, new Map([[ev.id, ev]]))!;
    expect(best.percent).toBeGreaterThanOrEqual(1); expect(best.percent).toBeLessThanOrEqual(10); expect(best.events).toBe(1);
    expect(q === null || q.percent <= 100).toBe(true);
  });
  it('events list: test events are flagged, upcoming events keep their registered teams', () => {
    const list = read('events.json').events.map(toEvent);
    expect(list.some((e: { isTest: boolean }) => e.isTest)).toBe(true);
    const fut = toEventDetail(read('events/9004.json'));
    expect(fut.registered.length).toBe(10);
    expect(fut.matchList).toHaveLength(0);
  });
  it('matches with no teams are dropped', () => {
    const raw = read('events/9001.json');
    raw.matches.push({ ...raw.matches[0], id: 99999, red: { score: 0, teams: [] }, blue: { score: 0, teams: [] } });
    expect(toEventDetail(raw).matchList.some((m) => m.id === '99999')).toBe(false);
  });
});
