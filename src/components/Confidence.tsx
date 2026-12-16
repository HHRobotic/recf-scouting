import { InfoTip } from './ui';

// Share of winners called correctly at each strength of call, walk-forward on 4,451 matches (measured Dec 16, 2026).
const LEVELS = [{ name: 'High', from: 75, correct: 85 }, { name: 'Medium', from: 60, correct: 69 }, { name: 'Low', from: 0, correct: 54 }];
export const callConfidence = (redPct: number) => LEVELS.find((l) => Math.max(redPct, 100 - redPct) >= l.from)!;

export function Confidence({ redPct }: { redPct: number }) {
  const c = callConfidence(redPct);
  return <span className="muted">{c.name} confidence <InfoTip label="About this confidence level" text={`In testing, ${c.name.toLowerCase()} confidence calls picked the winner about ${c.correct}% of the time. That was measured before any results from the event were added.`} /></span>;
}
