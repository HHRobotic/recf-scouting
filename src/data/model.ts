import type { Team } from './types';

// Logistic regression fitted on 5,700 real matches (Dec 2026), each using only data from before it.
// Weights: rating, win record, matches played, CCWM, OPR, DPR, best solo score. TrueSkill has no per-match history, so it is not an input.
export const teamStrength = (t: Team) =>
  (0.76 * (t.rating ?? 1500)) / 400 + (1.131 * (t.wins - t.losses)) / (t.matches + 8) + (0.647 * Math.log1p(t.matches)) / 4
  + (0.263 * (t.ccwmAvg ?? 0)) / 50 + (0.198 * (t.oprAvg ?? 0)) / 50 - (0.066 * (t.dprAvg ?? 0)) / 50 + (2.697 * (t.score ?? 0)) / 100;

const mean = (ts: Team[]) => ts.reduce((a, t) => a + teamStrength(t), 0) / ts.length;
/** Red's chance of winning, 0 to 1. */
export const winChance = (red: Team[], blue: Team[]) => 1 / (1 + Math.exp(mean(blue) - mean(red)));
