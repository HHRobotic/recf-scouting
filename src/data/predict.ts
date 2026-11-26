import { CONFIDENCE_HIGH_MATCHES, CONFIDENCE_MEDIUM_MATCHES, ENSEMBLE_ELO_WEIGHT, TRUESKILL_BETA, CLOSE_MATCH_MARGIN } from '../config/constants';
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
  return {
    red: p, eloOnly: e, tsOnly: t,
    headline: close ? 'Close match' : pct > 50 ? 'Red is favored' : 'Blue is favored',
    favored: close ? null : pct > 50 ? 'red' : 'blue',
    confidence: minMatches >= CONFIDENCE_HIGH_MATCHES ? 'High' : minMatches >= CONFIDENCE_MEDIUM_MATCHES ? 'Medium' : 'Low',
    minMatches,
    poolMix: hasPoolMix(all),
    provisional: all.some((x) => x.provisional),
    duplicate: new Set(codes).size !== codes.length,
  };
}
