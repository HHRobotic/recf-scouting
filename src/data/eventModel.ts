// Predictions that lean on how teams are doing AT an event, not just on their long-run ratings.
// A team can be much better or worse this weekend than its season rating says, so as matches are played the model trusts
// each team's results at the event more and more.
import { buildAlliances, seriesWinProbability, type AllianceTable } from './alliances';
import { buildSeries } from './bracket';
import { phi } from './predict';
import type { EventDetail, EventMatch } from './types';

/** After this many matches per team at an event, its results there carry half of the prediction (weight n / (n + this)). */
export const EVENT_FORM_HALF_MATCHES = 6;
/** The most the event's own results can ever carry. */
export const EVENT_FORM_MAX_WEIGHT = 0.75;
export const MARGIN_SIGMA_DEFAULT = 22;
const SIGMA_MIN = 10, SIGMA_MAX = 45, SIGMA_MIN_MATCHES = 10;

const ROUND_RANK: Record<number, number> = { 1: 0, 2: 1, 6: 2, 3: 3, 4: 4, 5: 5 };
/** The order matches are played in. The round codes are not in playing order (the Round of 16 is 6). */
export const orderMatches = (ms: EventMatch[]) =>
  [...ms].sort((a, b) => (ROUND_RANK[a.round] ?? 9) - (ROUND_RANK[b.round] ?? 9) || a.instance - b.instance || a.matchnum - b.matchnum || (Number(a.id) || 0) - (Number(b.id) || 0));

const isScored = (m: EventMatch) => m.scored && m.red.score != null && m.blue.score != null && m.red.teams.length > 0 && m.blue.teams.length > 0;

/** Each team's average scoring margin at the event so far (its alliance's score minus the other alliance's, per match). */
export class FormTracker {
  private sums = new Map<string, { n: number; sum: number }>();
  private margins: number[] = [];
  add(m: EventMatch) {
    if (!isScored(m)) return;
    const margin = m.red.score! - m.blue.score!;
    this.margins.push(margin);
    for (const [teams, sign] of [[m.red.teams, 1], [m.blue.teams, -1]] as const) {
      for (const t of teams) {
        if (t.sitting) continue; // a surrogate match does not tell us about the team
        const s = this.sums.get(t.code) ?? { n: 0, sum: 0 };
        s.n++; s.sum += sign * margin; this.sums.set(t.code, s);
      }
    }
  }
  form(code: string) { const s = this.sums.get(code); return s && s.n > 0 ? { n: s.n, margin: s.sum / s.n } : undefined; }
  /** Typical spread of a match margin, used to turn a margin difference into a win chance. */
  sigma() {
    if (this.margins.length < SIGMA_MIN_MATCHES) return MARGIN_SIGMA_DEFAULT;
    const mean = this.margins.reduce((a, b) => a + b, 0) / this.margins.length;
    const sd = Math.sqrt(this.margins.reduce((a, b) => a + (b - mean) ** 2, 0) / this.margins.length);
    return Math.min(SIGMA_MAX, Math.max(SIGMA_MIN, sd));
  }
}
export const trackerFor = (matches: EventMatch[]) => { const t = new FormTracker(); orderMatches(matches).forEach((m) => t.add(m)); return t; };

export interface Blend { p: number; pLong: number; pEvent: number | null; weight: number }

/**
 * Red's win chance: the long-run chance (pLong) mixed with a chance worked out from how the four teams have done at this event.
 * The event part gets more weight the more matches the least-seen team has played there, up to EVENT_FORM_MAX_WEIGHT.
 * With no event results yet the answer is just pLong.
 */
export function blendWithEvent(pLong: number, red: string[], blue: string[], tracker: FormTracker): Blend {
  const forms = [...red, ...blue].map((c) => tracker.form(c));
  if (!red.length || !blue.length || forms.some((f) => !f)) return { p: pLong, pLong, pEvent: null, weight: 0 };
  const n = Math.min(...forms.map((f) => f!.n));
  const weight = Math.min(EVENT_FORM_MAX_WEIGHT, n / (n + EVENT_FORM_HALF_MATCHES));
  const mean = (codes: string[]) => codes.reduce((a, c) => a + tracker.form(c)!.margin, 0) / codes.length;
  const pEvent = phi((mean(red) - mean(blue)) / tracker.sigma());
  return { p: (1 - weight) * pLong + weight * pEvent, pLong, pEvent, weight };
}

/** Elo win chance from two alliances' average rating. */
export const eloChance = (red: number[], blue: number[]) => 1 / (1 + Math.pow(10, (blue.reduce((a, b) => a + b, 0) / blue.length - red.reduce((a, b) => a + b, 0) / red.length) / 400));

// ---------------------------------------------------------------------------------------------------------------------------
// Looking back: what would the model have said BEFORE each match?
// Today's ratings already contain a match's own result, so using them would flatter the model. Instead each match is called with
// the Elo each team had going into it, and with event results from matches played earlier at that event only.
// TrueSkill history is not saved per match, so the long-run part of a look-back is Elo alone.
// ---------------------------------------------------------------------------------------------------------------------------

export interface MatchCall {
  id: string; name: string; round: number;
  /** Red's chance, as the model called it before the match. */
  p: number; pLong: number; pEvent: number | null; weight: number;
  winner: 'red' | 'blue' | null;
  /** Score projected before the match, and what was actually scored. */
  proj: { red: number; blue: number }; final: { red: number; blue: number };
  /** Null for a tie, or a 50/50 call. */
  correct: boolean | null; correctLong: boolean | null;
}

/** Projected score from a win chance: the usual match total, split by a margin. MARGIN was fitted on real matches (model chances, 4,871 of them). */
export function projectScore(p: number, total = TYPICAL_TOTAL) {
  const margin = MARGIN_PER_CHANCE * (p - 0.5);
  return { red: Math.round((total + margin) / 2), blue: Math.round((total - margin) / 2) };
}
export const TYPICAL_TOTAL = 100;
const MARGIN_PER_CHANCE = 112;

/** 1 for calling the winner, however far off the score was. A miss earns up to half, for a close score or a low-confidence call. */
export function callPoints(c: MatchCall) {
  if (c.correct) return 1;
  const off = Math.abs((c.proj.red - c.proj.blue) - (c.final.red - c.final.blue));
  return 0.5 * Math.max(0, 1 - off / 50, 1 - 2 * Math.abs(c.p - 0.5));
}

export function backtestMatches(ev: EventDetail): MatchCall[] {
  const tracker = new FormTracker();
  const calls: MatchCall[] = [];
  let sum = 0, count = 0;
  for (const m of orderMatches(ev.matchList)) {
    if (!isScored(m)) continue;
    const reds = m.red.teams.map((t) => t.eloBefore), blues = m.blue.teams.map((t) => t.eloBefore);
    if (reds.every((x) => x != null) && blues.every((x) => x != null)) {
      const pLong = ev.pre?.[`${m.name}|${m.red.teams.map((t) => t.code).sort().join(',')}`] ?? eloChance(reds as number[], blues as number[]);
      const b = blendWithEvent(pLong, m.red.teams.map((t) => t.code), m.blue.teams.map((t) => t.code), tracker);
      const winner = m.red.score === m.blue.score ? null : m.red.score! > m.blue.score! ? 'red' : 'blue';
      const side = (p: number) => (p > 0.5 ? 'red' : p < 0.5 ? 'blue' : null);
      calls.push({
        id: m.id, name: m.name, round: m.round, p: b.p, pLong, pEvent: b.pEvent, weight: b.weight, winner,
        proj: projectScore(b.p, count ? sum / count : TYPICAL_TOTAL), final: { red: m.red.score!, blue: m.blue.score! },
        correct: winner && side(b.p) ? side(b.p) === winner : null, correctLong: winner && side(pLong) ? side(pLong) === winner : null,
      });
    }
    sum += m.red.score! + m.blue.score!; count++;
    tracker.add(m); // only now: later matches may learn from this one
  }
  return calls;
}

export interface Tally { n: number; correct: number }
export interface Accuracy {
  called: number; decided: number; ties: number;
  all: Tally; allLong: Tally; quals: Tally; playoffs: Tally;
  /** Calls made with at least 70% confidence either way. */
  confident: Tally;
  /** Average of callPoints over decided calls, 0 to 1. */
  score: number | null;
  /** Mean squared error of the win chances (lower is better; 0.25 is a coin flip). */
  brier: number | null; brierLong: number | null;
}
const tally = (cs: MatchCall[], f: (c: MatchCall) => boolean | null): Tally => { const d = cs.filter((c) => f(c) != null); return { n: d.length, correct: d.filter((c) => f(c)).length }; };

export function summarizeCalls(calls: MatchCall[]): Accuracy {
  const decided = calls.filter((c) => c.winner && c.correct != null);
  const brier = (f: (c: MatchCall) => number) => (decided.length ? decided.reduce((a, c) => a + (f(c) - (c.winner === 'red' ? 1 : 0)) ** 2, 0) / decided.length : null);
  return {
    score: decided.length ? decided.reduce((a, c) => a + callPoints(c), 0) / decided.length : null,
    called: calls.length, decided: decided.length, ties: calls.filter((c) => !c.winner).length,
    all: tally(calls, (c) => c.correct), allLong: tally(calls, (c) => c.correctLong),
    quals: tally(calls.filter((c) => c.round === 2), (c) => c.correct), playoffs: tally(calls.filter((c) => c.round > 2), (c) => c.correct),
    confident: tally(calls.filter((c) => c.p >= 0.7 || c.p <= 0.3), (c) => c.correct),
    brier: brier((c) => c.p), brierLong: brier((c) => c.pLong),
  };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Alliances: what did the model expect before the playoffs started, and how did it turn out?
// ---------------------------------------------------------------------------------------------------------------------------

export interface AllianceLookBack {
  rows: { seed: number; teams: string[]; predictedChance: number; projected: number; expectedWins: number; actualWins: number; finish: string }[];
  /** True once the final has been decided, so the accuracy numbers mean something. */
  complete: boolean;
  champion: { seed: number; chance: number; rank: number } | null;
  /** Series where the alliance the model favored won, out of all decided series. */
  favorites: Tally;
  /** Average gap between rounds won and rounds expected, and how many alliances were within one round. */
  missRounds: number | null; withinOne: Tally;
  table: AllianceTable;
}

const FINISH: Record<number, string> = { 6: 'Out in R16', 3: 'Out in QF', 4: 'Out in SF', 5: 'Finalist' };

/**
 * @param bestOfThree whether this event plays a best-of-three final
 * Pre-playoff strength is each team's Elo going into its first playoff match, mixed with how it did in qualification.
 */
export function lookBackAlliances(ev: EventDetail, bestOfThree: boolean): AllianceLookBack | null {
  const ordered = orderMatches(ev.matchList);
  const playoff = ordered.filter((m) => m.round > 2 && isScored(m) || m.round > 2 && m.red.teams.length && m.blue.teams.length);
  if (!playoff.length) return null;
  const tracker = new FormTracker();
  ordered.filter((m) => m.round === 2).forEach((m) => tracker.add(m)); // qualification only
  const entry = new Map<string, number>(); // Elo before each team's first playoff match
  for (const m of playoff) for (const t of [...m.red.teams, ...m.blue.teams]) if (!entry.has(t.code) && t.eloBefore != null) entry.set(t.code, t.eloBefore);
  const winProb = (a: string[], b: string[]) => {
    const ea = a.map((c) => entry.get(c)), eb = b.map((c) => entry.get(c));
    if (ea.some((x) => x == null) || eb.some((x) => x == null)) return 0.5;
    return blendWithEvent(eloChance(ea as number[], eb as number[]), a, b, tracker).p;
  };
  const before = buildAlliances(playoff, winProb, { bestOfThreeFinal: bestOfThree, ignoreResults: true });
  const actual = buildAlliances(playoff, () => 0.5, { bestOfThreeFinal: bestOfThree });
  if (!before || !actual) return null;
  const complete = actual.champion != null;
  const ranked = [...before.alliances].sort((a, b) => b.titleChance - a.titleChance);
  const rows = before.alliances.map((a) => {
    const act = actual.alliances.find((x) => x.seed === a.seed)!;
    return { seed: a.seed, teams: a.teams, predictedChance: a.titleChance, projected: a.projected, expectedWins: a.expectedWins, actualWins: act.seriesWon,
      finish: act.status === 'champion' ? 'Champion' : act.status === 'eliminated' ? FINISH[act.outIn ?? 0] ?? 'Out' : 'Still in' };
  });
  // Did the alliance the model favored win each decided series?
  const rosters = new Map(actual.alliances.map((a) => [a.seed, a.teams]));
  let calls = 0, right = 0;
  for (const s of buildSeries(playoff)) {
    if (!s.winner || s.seedA == null || s.seedB == null) continue;
    const need = s.round === 5 ? before.finalWinsNeeded : 1;
    const q = winProb(rosters.get(s.seedA) ?? [], rosters.get(s.seedB) ?? []);
    const pa = seriesWinProbability(q, 0, 0, need);
    if (pa === 0.5) continue;
    calls++; if ((pa > 0.5) === (s.winner === 'a')) right++;
  }
  const diffs = rows.map((r) => Math.abs(r.expectedWins - r.actualWins));
  return {
    rows, complete,
    champion: actual.champion != null ? { seed: actual.champion, chance: before.alliances.find((a) => a.seed === actual.champion)!.titleChance, rank: ranked.findIndex((a) => a.seed === actual.champion) + 1 } : null,
    favorites: { n: calls, correct: right },
    missRounds: complete && diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : null,
    withinOne: { n: diffs.length, correct: diffs.filter((d) => d <= 1).length },
    table: before,
  };
}
