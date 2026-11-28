import { CONFIDENCE_HIGH_MATCHES, CONFIDENCE_MEDIUM_MATCHES, ENSEMBLE_ELO_WEIGHT, TRUESKILL_BETA, CLOSE_MATCH_MARGIN, ELO_K_MAX, ELO_K_MIN, ELO_K_DECAY_MATCHES, ELO_WIN_FLOOR, ELO_MAX_DELTA, RANGE_MARGIN } from '../config/constants';
import { hasPoolMix } from './derive';
import type { Team } from './types';

/** Standard normal CDF (Abramowitz and Stegun 7.1.26 error function). */
export function phi(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return 0.5 * (1 + (x >= 0 ? y : -y));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export const eloProb = (red: Team[], blue: Team[]): number | null => {
  const r = red.map((t) => t.rating), b = blue.map((t) => t.rating);
  if (r.some((x) => x == null) || b.some((x) => x == null) || !r.length || !b.length) return null;
  return 1 / (1 + Math.pow(10, (mean(b as number[]) - mean(r as number[])) / 400));
};

export const tsProb = (red: Team[], blue: Team[]): number | null => {
  const all = [...red, ...blue];
  if (!red.length || !blue.length || all.some((t) => t.tsMu == null || t.tsSigma == null)) return null;
  const mu = (ts: Team[]) => ts.reduce((a, t) => a + t.tsMu!, 0);
  const s2 = (ts: Team[]) => ts.reduce((a, t) => a + t.tsSigma! ** 2, 0);
  const denom = Math.sqrt(all.length * TRUESKILL_BETA ** 2 + s2(red) + s2(blue));
  return phi((mu(red) - mu(blue)) / denom);
};

export const kFactor = (n: number) => ELO_K_MIN + (ELO_K_MAX - ELO_K_MIN) * Math.max(0, 1 - n / ELO_K_DECAY_MATCHES);

/** Rough score estimate: each alliance's own OPR blended with what the other side usually concedes (DPR). */
export function scoreEstimate(red: Team[], blue: Team[]): { red: number; blue: number } | null {
  const all = [...red, ...blue];
  if (!red.length || !blue.length || all.some((t) => t.oprAvg == null || t.dprAvg == null)) return null;
  const sum = (ts: Team[], f: (t: Team) => number) => ts.reduce((a, t) => a + f(t), 0);
  const r = (sum(red, (t) => t.oprAvg!) + sum(blue, (t) => t.dprAvg!)) / 2;
  const b = (sum(blue, (t) => t.oprAvg!) + sum(red, (t) => t.dprAvg!)) / 2;
  return { red: Math.max(0, r), blue: Math.max(0, b) };
}

export interface EloChange { team: Team; side: 'red' | 'blue'; ifRedWins: number; ifBlueWins: number }

/**
 * Rating change each team would get, using the same formula as recf_elo.py (K by matches played, win credit by margin,
 * clamped, and never negative for a win or positive for a loss). The margin comes from the score estimate when there is one, otherwise a typical 25%.
 */
export function eloChanges(red: Team[], blue: Team[], est: { red: number; blue: number } | null): EloChange[] | null {
  const e = eloProb(red, blue);
  if (e == null) return null;
  const margin = est && est.red + est.blue > 0 ? Math.max(0.1, Math.abs(est.red - est.blue) / (est.red + est.blue)) : 0.25;
  const winCredit = 0.5 + 0.5 * (ELO_WIN_FLOOR + (1 - ELO_WIN_FLOOR) * margin);
  const d = (t: Team, score: number, exp: number) => {
    const raw = Math.max(-ELO_MAX_DELTA, Math.min(ELO_MAX_DELTA, kFactor(t.matches) * (score - exp)));
    // Same rule as recf_elo.py: a win never lowers a rating and a loss never raises one.
    return score > 0.5 ? Math.max(0, raw) : score < 0.5 ? Math.min(0, raw) : raw;
  };
  return [
    ...red.map((t) => ({ team: t, side: 'red' as const, ifRedWins: d(t, winCredit, e), ifBlueWins: d(t, 1 - winCredit, e) })),
    ...blue.map((t) => ({ team: t, side: 'blue' as const, ifRedWins: d(t, 1 - winCredit, 1 - e), ifBlueWins: d(t, winCredit, 1 - e) })),
  ];
}

export interface Prediction {
  red: number; // 0 to 1, combined
  eloOnly: number | null;
  tsOnly: number | null;
  headline: 'Close match' | 'Red is favored' | 'Blue is favored';
  favored: 'red' | 'blue' | null;
  confidence: 'High' | 'Medium' | 'Low';
  minMatches: number;
  poolMix: boolean;
  provisional: boolean;
  duplicate: boolean;
  /** Likely range for Red's win chance, in percent. Spans both models, widened by how much data the teams have. */
  range: { lo: number; hi: number };
  score: { red: number; blue: number } | null;
  elo: EloChange[] | null;
}

export function predict(red: Team[], blue: Team[]): Prediction | null {
  const e = eloProb(red, blue), t = tsProb(red, blue);
  if (e == null && t == null) return null;
  const w = ENSEMBLE_ELO_WEIGHT;
  const p = e != null && t != null ? w * e + (1 - w) * t : (e ?? t)!;
  const pct = p * 100;
  const close = Math.abs(pct - 50) <= CLOSE_MATCH_MARGIN;
  const all = [...red, ...blue];
  const minMatches = Math.min(...all.map((x) => x.matches));
  const codes = all.map((x) => x.team);
  const confidence = minMatches >= CONFIDENCE_HIGH_MATCHES ? 'High' : minMatches >= CONFIDENCE_MEDIUM_MATCHES ? 'Medium' : 'Low';
  const probs = [p, e, t].filter((x): x is number => x != null).map((x) => x * 100);
  const m = RANGE_MARGIN[confidence];
  const range = { lo: Math.max(1, Math.round(Math.min(...probs) - m)), hi: Math.min(99, Math.round(Math.max(...probs) + m)) };
  const score = scoreEstimate(red, blue);
  return {
    red: p, eloOnly: e, tsOnly: t,
    headline: close ? 'Close match' : pct > 50 ? 'Red is favored' : 'Blue is favored',
    favored: close ? null : pct > 50 ? 'red' : 'blue',
    confidence, range, score, elo: eloChanges(red, blue, score),
    minMatches,
    poolMix: hasPoolMix(all),
    provisional: all.some((x) => x.provisional),
    duplicate: new Set(codes).size !== codes.length,
  };
}
