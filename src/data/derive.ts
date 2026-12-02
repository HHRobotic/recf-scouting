// Everything computed from the loaded data. No raw column names here, only typed objects.
import { BADGE_STEPS, IMPROVING_ELO, IMPROVING_MATCHES, SIMILAR_COUNT, SIMILAR_MISSING_PART_PENALTY, STREAK_MATCHES, STRENGTH_CCWM_TOP, STRENGTH_CODING_TOP, STRENGTH_DPR_TOP, STRENGTH_DRIVING_TOP, STRENGTH_OPR_TOP, STRENGTH_ROUNDED_TOP, STRENGTH_VETERAN_TOP, STRENGTH_WINRATE_MIN_MATCHES, STRENGTH_WINRATE_TOP, TIERS } from '../config/constants';
import { METRIC_BY_KEY, type MetricKey } from '../config/metrics';
import type { SoloRow, Team } from './types';

export interface Core {
  teams: Team[];
  byCode: Map<string, Team>;
  solo: SoloRow[];
  soloByCode: Map<string, SoloRow>;
  regions: { name: string; count: number }[];
  hasGrades: boolean;
  /** Fixed overall rank for a metric among ranked teams. Filters never change it. */
  overall: (key: MetricKey) => Map<string, number>;
}

export const normCode = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '');
const keyOf = (s: string) => normCode(s);

export function buildCore(teams: Team[], solo: SoloRow[]): Core {
  const byCode = new Map(teams.map((t) => [keyOf(t.team), t]));
  const soloByCode = new Map(solo.map((s) => [keyOf(s.team), s]));
  const counts = new Map<string, number>();
  for (const t of teams) counts.set(t.region, (counts.get(t.region) ?? 0) + 1);
  const regions = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  const cache = new Map<MetricKey, Map<string, number>>();
  const overall = (key: MetricKey) => {
    if (!cache.has(key)) cache.set(key, computeOverall(teams, key));
    return cache.get(key)!;
  };
  return { teams, byCode, solo, soloByCode, regions, hasGrades: teams.some((t) => t.grade), overall };
}

/** Competition ranking (1, 2, 2, 4) among ranked teams. Uses the backend rank when it exists. */
function computeOverall(teams: Team[], key: MetricKey): Map<string, number> {
  const m = METRIC_BY_KEY[key];
  const out = new Map<string, number>();
  if (m.fixedRank && teams.some((t) => m.fixedRank!(t) != null)) {
    for (const t of teams) {
      const r = m.fixedRank(t);
      if (r != null) out.set(keyOf(t.team), r);
    }
    return out;
  }
  const pool = teams.filter((t) => !t.provisional && m.get(t) != null);
  pool.sort((a, b) => (m.dir === 'desc' ? m.get(b)! - m.get(a)! : m.get(a)! - m.get(b)!));
  let last: number | null = null;
  let rank = 0;
  pool.forEach((t, i) => {
    const v = m.get(t)!;
    if (v !== last) { rank = i + 1; last = v; }
    out.set(keyOf(t.team), rank);
  });
  return out;
}

export const tierFor = (v: number | null) => (v == null ? null : TIERS.find((t) => v >= t.min)?.label ?? null);
export const badgeStep = (v: number | null) => (v == null ? 0 : v >= BADGE_STEPS[1] ? 2 : v >= BADGE_STEPS[0] ? 1 : 0);

export const gradeShort = (g: string | null) => (g === 'High School' ? 'HS' : g === 'Middle School' ? 'MS' : '');

const better = (m: MetricKey, a: Team, b: Team) => {
  const met = METRIC_BY_KEY[m];
  const av = met.get(a), bv = met.get(b);
  if (av == null || bv == null) return false;
  return met.dir === 'desc' ? av > bv : av < bv;
};

export interface RankLine {
  overall: number | null;
  region: number | null;
  regionOf: number;
  grade: number | null;
  gradeOf: number;
}
/** "TrueSkill #212 overall, #14 Texas HS" comes from this. */
export function rankLine(core: Core, t: Team, key: MetricKey): RankLine {
  const met = METRIC_BY_KEY[key];
  const pool = core.teams.filter((x) => !x.provisional && met.get(x) != null);
  const overall = core.overall(key).get(keyOf(t.team)) ?? null;
  const inRegion = pool.filter((x) => x.region === t.region && (!t.grade || x.grade === t.grade));
  const inGrade = pool.filter((x) => !t.grade || x.grade === t.grade);
  const pos = (arr: Team[]) => (met.get(t) == null || t.provisional ? null : arr.filter((x) => better(key, x, t)).length + 1);
  return { overall, region: pos(inRegion), regionOf: inRegion.length, grade: pos(inGrade), gradeOf: inGrade.length };
}

/** Smallest "top N%" the team falls in, among ranked teams (all teams for Team Rating). */
export function topPercent(core: Core, t: Team, key: MetricKey): number | null {
  const met = METRIC_BY_KEY[key];
  if (met.get(t) == null) return null;
  const pool = core.teams.filter((x) => met.get(x) != null && (key === 'value' || !x.provisional));
  if (!pool.length || (key !== 'value' && t.provisional)) return null;
  const ahead = pool.filter((x) => better(key, x, t)).length;
  return Math.max(1, Math.ceil((100 * (ahead + 1)) / pool.length));
}

export type ConfidenceLevel = 'Low' | 'Medium' | 'High';
export const confidenceLevel = (t: Team): ConfidenceLevel => (['Low', 'Medium', 'High'] as const)[confidenceDots(t) - 1];
export function confidenceDots(t: Team): 1 | 2 | 3 {
  const s = t.tsSigma;
  if (s == null) return 1;
  return s < 2.6 ? 3 : s < 3.6 ? 2 : 1;
}

export interface Strength { label: string; pct: number | null; hint: string }
/** One recent match for the streak and trend tickers: did the team win, and how much Elo did it gain. Newest first. */
export interface RecentMatch { win: boolean; eloDelta: number | null }

/** Share of `values` strictly better than v (0 = best). */
const shareAhead = (values: number[], v: number, lowerIsBetter = false) => (values.length ? values.filter((x) => (lowerIsBetter ? x < v : x > v)).length / values.length : 1);
const pctOf = (share: number) => Math.max(1, Math.ceil(share * 100));

/** Tickers for a team, each backed by a definite stat. Detail-based ones (streak, trend) appear only when match history is passed in. */
export function strengths(core: Core, t: Team, recent?: RecentMatch[]): Strength[] {
  const out: Strength[] = [];
  const s = core.soloByCode.get(keyOf(t.team));
  if (s && core.solo.length) {
    const codingShare = shareAhead(core.solo.map((r) => r.coding), s.coding), drivingShare = shareAhead(core.solo.map((r) => r.driving), s.driving);
    if (s.coding > 0 && codingShare <= STRENGTH_CODING_TOP) out.push({ label: 'Good coder', pct: pctOf(codingShare), hint: 'coding score among solo teams' });
    if (s.driving > 0 && drivingShare <= STRENGTH_DRIVING_TOP) out.push({ label: 'Good driver', pct: pctOf(drivingShare), hint: 'driving score among solo teams' });
    if (s.coding > 0 && s.driving > 0 && codingShare <= STRENGTH_ROUNDED_TOP && drivingShare <= STRENGTH_ROUNDED_TOP && !(codingShare <= STRENGTH_CODING_TOP && drivingShare <= STRENGTH_DRIVING_TOP)) {
      out.push({ label: 'Well rounded', pct: pctOf(Math.max(codingShare, drivingShare)), hint: 'both coding and driving scores among solo teams' });
    }
  }
  const ranked = core.teams.filter((x) => !x.provisional);
  const have = (f: (x: Team) => number | null) => ranked.map(f).filter((v): v is number => v != null);
  if (!t.provisional) {
    if (t.oprAvg != null) { const sh = shareAhead(have((x) => x.oprAvg), t.oprAvg); if (sh <= STRENGTH_OPR_TOP) out.push({ label: 'High scoring', pct: pctOf(sh), hint: 'OPR among ranked teams' }); }
    if (t.dprAvg != null) { const sh = shareAhead(have((x) => x.dprAvg), t.dprAvg, true); if (sh <= STRENGTH_DPR_TOP) out.push({ label: 'Lockdown defense', pct: pctOf(sh), hint: 'DPR among ranked teams' }); }
    if (t.ccwmAvg != null) { const sh = shareAhead(have((x) => x.ccwmAvg), t.ccwmAvg); if (sh <= STRENGTH_CCWM_TOP) out.push({ label: 'Big margins', pct: pctOf(sh), hint: 'CCWM among ranked teams' }); }
    if (t.winPct != null && t.matches >= STRENGTH_WINRATE_MIN_MATCHES) {
      const pool = ranked.filter((x) => x.winPct != null && x.matches >= STRENGTH_WINRATE_MIN_MATCHES).map((x) => x.winPct!);
      const sh = shareAhead(pool, t.winPct); if (sh <= STRENGTH_WINRATE_TOP) out.push({ label: 'Rarely loses', pct: pctOf(sh), hint: `win rate among teams with ${STRENGTH_WINRATE_MIN_MATCHES}+ matches` });
    }
    const sh = shareAhead(have((x) => x.matches), t.matches); if (sh <= STRENGTH_VETERAN_TOP && t.matches >= 30) out.push({ label: 'Veteran', pct: pctOf(sh), hint: 'matches played among ranked teams' });
  }
  if (recent && recent.length >= STREAK_MATCHES && recent.slice(0, STREAK_MATCHES).every((m) => m.win)) out.push({ label: 'Hot streak', pct: null, hint: `won the last ${STREAK_MATCHES} matches` });
  if (recent) {
    const last = recent.slice(0, IMPROVING_MATCHES);
    const gained = last.reduce((a, m) => a + (m.eloDelta ?? 0), 0);
    if (last.length >= IMPROVING_MATCHES && last.some((m) => m.eloDelta != null) && gained >= IMPROVING_ELO) out.push({ label: 'Improving', pct: null, hint: `gained ${Math.round(gained)} Elo over the last ${IMPROVING_MATCHES} matches` });
  }
  return out;
}

export interface SimilarTeam { team: Team; /** 0 to 100, 100 = identical rating breakdown */ similarity: number }
const PARTS = ['valueElo', 'valueTs', 'valueCcwm', 'valueSolo'] as const;

/** Root-mean-square gap between the four Team Rating parts (Elo, TrueSkill, CCWM, Solo). */
export function breakdownDistance(a: Team, b: Team): number {
  let sum = 0;
  for (const p of PARTS) {
    const x = a[p], y = b[p];
    const d = x == null && y == null ? 0 : x == null || y == null ? SIMILAR_MISSING_PART_PENALTY : Math.abs(x - y);
    sum += d * d;
  }
  return Math.sqrt(sum / PARTS.length);
}

/** Teams whose rating breakdown looks most like this one. Same grade; ranked teams only unless this team is provisional. */
export function similarTeams(core: Core, t: Team, n = SIMILAR_COUNT, region?: string): SimilarTeam[] {
  if (t.value == null) return [];
  return core.teams
    .filter((x) => x !== t && x.value != null && (!t.grade || x.grade === t.grade) && (t.provisional || !x.provisional) && (!region || x.region === region))
    .map((x) => ({ team: x, d: breakdownDistance(t, x) }))
    .sort((a, b) => a.d - b.d || Math.abs(a.team.value! - t.value!) - Math.abs(b.team.value! - t.value!) || naturalCompare(a.team.team, b.team.team))
    .slice(0, n)
    .map(({ team, d }) => ({ team, similarity: Math.max(0, Math.round(100 - d)) }));
}

export const peersOf = (core: Core, t: Team) => core.teams.filter((x) => x.region === t.region && (!t.grade || x.grade === t.grade) && !x.provisional);

export const hasPoolMix = (teams: Team[]) => new Set(teams.map((t) => t.component ?? 'x')).size > 1;

/** Natural order so 1067X sorts before 79546B. */
export const naturalCompare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export function searchTeams(core: Core, q: string, limit = 8): Team[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const code = s.replace(/\s+/g, '');
  const prefix: Team[] = [], name: Team[] = [], other: Team[] = [];
  for (const t of core.teams) {
    const c = t.team.toLowerCase();
    if (c === code || c.startsWith(code)) prefix.push(t);
    else if (t.name.toLowerCase().includes(s)) name.push(t);
    else if (t.region.toLowerCase().includes(s) || (t.organization ?? '').toLowerCase().includes(s)) other.push(t);
  }
  const byRating = (a: Team, b: Team) => (b.tsRating ?? -1e9) - (a.tsRating ?? -1e9);
  prefix.sort((a, b) => a.team.length - b.team.length || naturalCompare(a.team, b.team));
  name.sort(byRating);
  other.sort(byRating);
  return [...prefix, ...name, ...other].slice(0, limit);
}
