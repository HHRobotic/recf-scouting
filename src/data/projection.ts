import { normCode, type Core } from './derive';
import { predict } from './predict';

export interface Projection {
  redWin: number; // 0 to 100
  blueWin: number;
  redScore: number | null;
  blueScore: number | null;
  confidence: 'Low' | 'Medium' | 'High';
}

/** Win chance and rough score for a match that has not been played. Null when any team has no rating yet. */
export function projectMatch(core: Core, red: string[], blue: string[]): Projection | null {
  const R = red.map((c) => core.byCode.get(normCode(c))), B = blue.map((c) => core.byCode.get(normCode(c)));
  if (!R.length || !B.length || R.some((t) => !t) || B.some((t) => !t)) return null;
  const p = predict(R as NonNullable<typeof R[number]>[], B as NonNullable<typeof B[number]>[]);
  if (!p) return null;
  const redWin = Math.round(p.red * 100);
  return { redWin, blueWin: 100 - redWin, redScore: p.score ? Math.round(p.score.red) : null, blueScore: p.score ? Math.round(p.score.blue) : null, confidence: p.confidence };
}
