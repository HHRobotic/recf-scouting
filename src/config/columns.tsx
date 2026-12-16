import { TeamLevel } from '../components/TeamLevel';
// Ratings table column registry. To add, remove, or reorder a column, edit this array only.
import type { ReactNode } from 'react';
import { VALUE_LABEL } from '../config/constants';
import { COPY } from './copy';
import { METRIC_BY_KEY, type MetricKey } from './metrics';
import { GradeChip, StarButton, TeamCell, ValueBadge } from '../components/team';
import { naturalCompare, type Core } from '../data/derive';
import type { Team } from '../data/types';
import { nf, pct, record } from '../lib/format';

export type Preset = 'basic' | 'advanced' | 'all';
export interface ColCtx { core: Core; rankMap: Map<string, number>; rankLabel: string; selected: Set<string>; toggle: (code: string) => void; /** Show the raw (unadjusted) Elo in small text under the Elo number. */ showRaw: boolean }

export interface RatingsCol {
  key: string;
  label: string | ((c: ColCtx) => string);
  tip?: string;
  /** Minimum width. Small columns (fixed) keep it; the rest share the leftover width equally. */
  width: number;
  fixed?: boolean;
  align?: 'right';
  sticky?: boolean;
  /** Which metric this column ranks by when it is the active sort (drives the Rank column). */
  metric?: MetricKey;
  defaultDir?: 'asc' | 'desc';
  sort?: (t: Team) => number | string | null;
  cell: (t: Team, i: number, c: ColCtx) => ReactNode;
  csv?: (t: Team, i: number, c: ColCtx) => unknown;
  csvLabel?: string;
  presets: Preset[]; // 'all' always includes every column
  mobileHidden?: boolean;
  /** Not a column: a switch. Raw Elo is drawn as small text under the Elo number instead of taking a column of its own. */
  virtual?: boolean;
  /** Export-only column that is included in the CSV whenever the column with this key is visible. */
  csvWith?: string;
}

const dash = '\u2014';
const B: Preset[] = ['basic', 'advanced', 'all'];
const A: Preset[] = ['advanced', 'all'];

export const RATINGS_COLS: RatingsCol[] = [
  {
    key: 'n', label: '#', tip: COPY.runningTip, width: 74, fixed: true, sticky: true, presets: B,
    cell: (t, i, c) => (
      <span className="runcell">
        <input type="checkbox" className={`cb ${c.selected.has(t.team) ? 'on' : ''}`} aria-label={`Select ${t.team} to compare`} checked={c.selected.has(t.team)} onClick={(e) => e.stopPropagation()} onChange={() => c.toggle(t.team)} />
        <span className="num">{i + 1}</span>
      </span>
    ),
    csv: (_t, i) => i + 1, csvLabel: 'Row',
  },
  { key: 'rank', label: (c) => c.rankLabel, tip: COPY.rankTip, width: 74, fixed: true, sticky: true, align: 'right', presets: B, cell: (t, _i, c) => <span className="num">{c.rankMap.get(t.team.toUpperCase()) ?? dash}</span>, csv: (t, _i, c) => c.rankMap.get(t.team.toUpperCase()) ?? '' },
  { key: 'team', label: 'Team', width: 124, sticky: true, defaultDir: 'asc', sort: (t) => t.team, presets: B, cell: (t) => <TeamCell t={t} star />, csv: (t) => `${t.team}`, csvLabel: 'Team' },
  { key: 'name', label: 'Name', width: 0, presets: [], cell: () => null, csv: (t) => t.name }, // export only (width 0 is filtered out of the view)
  { key: 'region', label: 'Region', width: 96, defaultDir: 'asc', sort: (t) => t.region, presets: B, cell: (t) => <span className="muted">{t.region}</span>, csv: (t) => t.region },
  { key: 'grade', label: 'Grade', width: 56, fixed: true, defaultDir: 'asc', sort: (t) => t.grade, presets: B, cell: (t) => <GradeChip grade={t.grade} />, csv: (t) => t.grade ?? '' },
  { key: 'value', label: VALUE_LABEL, tip: COPY.valueTip, width: 96, align: 'right', metric: 'value', sort: (t) => t.value, presets: B, cell: (t) => <ValueBadge value={t.value} />, csv: (t) => t.value ?? '' },
  { key: 'level', label: 'Comp. level', tip: 'How tough the team\u2019s events have been, 0 to 100, from match scores. 50 is typical. Team Rating is adjusted slightly for it.', width: 70, fixed: true, align: 'right', presets: A, cell: (t) => <TeamLevel code={t.team} /> },
  { key: 'ts', label: 'TrueSkill', tip: COPY.tsTip, width: 72, align: 'right', metric: 'ts', sort: (t) => t.tsRating, presets: B, cell: (t) => <span className="num">{nf(t.tsRating, 1)}</span>, csv: (t) => t.tsRating ?? '' },
  { key: 'elo', label: 'Elo', tip: COPY.eloTip, width: 66, align: 'right', metric: 'elo', sort: (t) => t.adjRating, presets: B, cell: (t, _i, c) => (c.showRaw ? <span className="num muted">{nf(t.adjRating)}<span style={{ display: 'block', fontSize: 11, opacity: 0.8 }} title="Raw Elo, before the adjustment that pulls teams with few matches toward the middle">raw {nf(t.rating)}</span></span> : <span className="num muted">{nf(t.adjRating)}</span>), csv: (t) => t.adjRating ?? '' },
  { key: 'record', label: 'W-L-T', width: 80, align: 'right', sort: (t) => (t.matches ? t.wins : null), presets: B, cell: (t) => <span className="rec">{record(t.wins, t.losses, t.ties)}</span>, csv: (t) => record(t.wins, t.losses, t.ties) },
  { key: 'winPct', label: 'Win%', tip: COPY.winTip, width: 56, fixed: true, align: 'right', sort: (t) => t.winPct, presets: B, cell: (t) => <span className="num">{pct(t.winPct)}</span>, csv: (t) => (t.winPct == null ? '' : Math.round(t.winPct * 100)) },
  { key: 'activity', label: 'Events / Matches', width: 84, fixed: true, align: 'right', sort: (t) => t.matches, presets: ['all'], cell: (t) => <span className="num">{t.events} / {t.matches}</span>, csv: (t) => t.matches, csvLabel: 'Matches' },
  { key: 'eventsExport', label: 'Events', width: 0, presets: [], cell: () => null, csv: (t) => t.events, csvLabel: 'Events', csvWith: 'activity' }, // export only: the column above shows both numbers
  { key: 'opr', label: 'OPR', tip: COPY.oprTip, width: 66, align: 'right', metric: 'opr', sort: (t) => t.oprAvg, presets: A, cell: (t) => <span className="num">{nf(t.oprAvg)}</span>, csv: (t) => t.oprAvg ?? '' },
  { key: 'dpr', label: 'DPR', tip: COPY.dprTip, width: 66, align: 'right', metric: 'dpr', defaultDir: 'asc', sort: (t) => t.dprAvg, presets: A, cell: (t) => <span className="num">{nf(t.dprAvg)}</span>, csv: (t) => t.dprAvg ?? '' },
  { key: 'ccwm', label: 'CCWM', tip: COPY.ccwmTip, width: 70, align: 'right', metric: 'ccwm', sort: (t) => t.ccwmAvg, presets: A, cell: (t) => <span className="num">{nf(t.ccwmAvg)}</span>, csv: (t) => t.ccwmAvg ?? '' },
  { key: 'solo', label: 'Solo combined', width: 84, align: 'right', sort: (t) => t.score, presets: A, cell: (t) => (t.score != null ? <span className="num">{t.score}<span className="muted" style={{ display: 'block', fontSize: 11.5 }}>{t.coding} coding, {t.driving} driving</span></span> : <span className="num">{dash}</span>), csv: (t) => t.score ?? '' },
    { key: 'rawElo', label: 'Raw Elo (under Elo)', width: 0, virtual: true, sort: undefined, presets: ['all'], cell: () => null, csv: (t) => t.rating ?? '', csvLabel: 'Raw Elo' },
];

export const viewCols = RATINGS_COLS.filter((c) => c.width > 0 && !c.virtual);
export const colLabel = (c: RatingsCol, ctx: ColCtx) => (typeof c.label === 'function' ? c.label(ctx) : c.label);

export function colsForPreset(preset: string, custom: string[] | null): RatingsCol[] {
  if (preset === 'custom' && custom) return viewCols.filter((c) => custom.includes(c.key) || c.key === 'n' || c.key === 'team');
  if (preset === 'all') return viewCols;
  return viewCols.filter((c) => c.presets.includes(preset as Preset));
}
/** Raw Elo shows under the Elo number in the All preset, or when ticked in the Columns menu. */
export const showRawElo = (preset: string, custom: string[] | null) => preset === 'all' || (preset === 'custom' && !!custom?.includes('rawElo'));

export function compareRows(rows: Team[], key: string, dir: 'asc' | 'desc'): Team[] {
  const col = RATINGS_COLS.find((c) => c.key === key) ?? RATINGS_COLS.find((c) => c.key === 'ts')!;
  const sort = col.sort!;
  const m = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = sort(a), y = sort(b);
    if (x == null && y == null) return naturalCompare(a.team, b.team);
    if (x == null) return 1; // blanks always sink
    if (y == null) return -1;
    if (typeof x === 'string' || typeof y === 'string') return m * naturalCompare(String(x), String(y)) || naturalCompare(a.team, b.team);
    return m * (x - y) || naturalCompare(a.team, b.team);
  });
}

export const activeMetric = (key: string): MetricKey => RATINGS_COLS.find((c) => c.key === key)?.metric ?? 'ts';
export const activeMetricLabel = (key: string) => METRIC_BY_KEY[activeMetric(key)].label;
void StarButton;
