// Metric registry: one place that says what each stat is called and how it behaves.
import { COPY } from './copy';
import { VALUE_LABEL } from './constants';
import type { Team } from '../data/types';

export type MetricKey = 'value' | 'ts' | 'elo' | 'ccwm' | 'opr' | 'dpr';

export interface Metric {
  key: MetricKey;
  label: string;
  short: string;
  tip: string;
  dir: 'desc' | 'asc'; // which direction is "better"
  digits: number;
  get: (t: Team) => number | null;
  /** Rank that already comes from the backend, when there is one. */
  fixedRank?: (t: Team) => number | null;
}

// Order here is the display priority used everywhere: Team Rating, TrueSkill, Elo, then CCWM, OPR, DPR.
export const METRICS: Metric[] = [
  { key: 'value', label: VALUE_LABEL, short: VALUE_LABEL, tip: COPY.valueTip, dir: 'desc', digits: 0, get: (t) => t.value },
  { key: 'ts', label: 'TrueSkill', short: 'TrueSkill', tip: COPY.tsTip, dir: 'desc', digits: 1, get: (t) => t.tsRating, fixedRank: (t) => t.tsRank },
  { key: 'elo', label: 'Elo', short: 'Elo', tip: COPY.eloTip, dir: 'desc', digits: 0, get: (t) => t.adjRating, fixedRank: (t) => t.eloRank },
  { key: 'ccwm', label: 'CCWM', short: 'CCWM', tip: COPY.ccwmTip, dir: 'desc', digits: 0, get: (t) => t.ccwmAvg, fixedRank: (t) => t.ccwmRank },
  { key: 'opr', label: 'OPR', short: 'OPR', tip: COPY.oprTip, dir: 'desc', digits: 0, get: (t) => t.oprAvg },
  { key: 'dpr', label: 'DPR', short: 'DPR', tip: COPY.dprTip, dir: 'asc', digits: 0, get: (t) => t.dprAvg },
];
export const METRIC_BY_KEY = Object.fromEntries(METRICS.map((m) => [m.key, m])) as Record<MetricKey, Metric>;
