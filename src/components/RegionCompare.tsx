import { useMemo, useRef, useState } from 'react';
import { VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import type { Core } from '../data/derive';
import { summarize } from '../data/gameStats';
import { useStatsFiles } from '../data/statsLoad';
import type { Grade } from '../data/types';
import { nf } from '../lib/format';
import { useClickOutside } from '../lib/hooks';
import { EmptyState, Icon, Th } from './ui';

interface Row {
  region: string; events: number; matches: number; avgAlliance: number | null; avgWinning: number | null; avgMargin: number | null; avgTotal: number | null;
  tie: number | null; upset: number | null; topAlliance: number | null; teams: number; avgRating: number | null;
}
const share = (n: number, d: number) => (d ? (n / d) * 100 : null);
const COLS: { key: keyof Row; label: string; tip?: string; fmt: (v: number | null) => string }[] = [
  { key: 'events', label: 'Events', fmt: (v) => nf(v) },
  { key: 'matches', label: 'Matches', fmt: (v) => nf(v) },
  { key: 'avgAlliance', label: 'Avg alliance score', fmt: (v) => nf(v, 1) },
  { key: 'avgWinning', label: 'Avg winning score', fmt: (v) => nf(v, 1) },
  { key: 'avgMargin', label: 'Avg winning margin', fmt: (v) => nf(v, 1) },
  { key: 'avgTotal', label: 'Avg total score', fmt: (v) => nf(v, 1) },
  { key: 'tie', label: 'Ties', fmt: (v) => (v == null ? '\u2014' : `${v.toFixed(1)}%`) },
  { key: 'upset', label: 'Playoff upsets', tip: COPY.statsUpsetTip, fmt: (v) => (v == null ? '\u2014' : `${v.toFixed(0)}%`) },
  { key: 'topAlliance', label: 'Highest alliance score', fmt: (v) => nf(v) },
  { key: 'teams', label: 'Ranked teams', fmt: (v) => nf(v) },
  { key: 'avgRating', label: `Avg ${VALUE_LABEL}`, fmt: (v) => nf(v, 1) },
];

function RegionPicker({ regions, picked, onChange }: { regions: { name: string; count: number }[]; picked: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  const list = regions.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
  const toggle = (n: string) => onChange(picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n]);
  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className="btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Regions: {picked.length ? `${picked.length} chosen` : 'none'} <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="pop" style={{ minWidth: 260 }}>
          <input className="input" style={{ width: '100%' }} autoFocus placeholder="Find a region" aria-label="Find a region" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="row" style={{ margin: '6px 0' }}>
            <button className="btn sm" onClick={() => onChange(regions.map((r) => r.name))}>Select all</button>
            <button className="btn sm ghost" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="pop-list" role="listbox" aria-multiselectable="true" aria-label="Regions">
            {list.map((r) => (
              <label key={r.name} className="pop-item" style={{ cursor: 'pointer' }}>
                <span className="check"><input type="checkbox" checked={picked.includes(r.name)} onChange={() => toggle(r.name)} /> {r.name}</span><span className="muted">{r.count}</span>
              </label>
            ))}
            {!list.length && <div className="muted" style={{ padding: 8 }}>No regions found.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Regions side by side. Loads only the chosen regions' events. */
export function RegionCompare({ regions, core, grade, picked, onPick }: {
  regions: { name: string; count: number }[]; core: Core; grade: Grade | ''; picked: string[]; onPick: (v: string[]) => void;
}) {
  const data = useStatsFiles(picked, false);
  const [sort, setSort] = useState<{ key: keyof Row; dir: 'asc' | 'desc' }>({ key: 'matches', dir: 'desc' });
  const loading = data.total > 0 && data.done < data.total;

  const rows = useMemo<Row[]>(() => {
    const by = new Map<string, typeof data.files>();
    for (const f of data.files) by.set(f.region ?? 'Unknown', [...(by.get(f.region ?? 'Unknown') ?? []), f]);
    return picked.filter((r) => by.has(r)).map((region) => {
      const s = summarize(by.get(region)!, core, { grade: grade || null });
      const teams = core.teams.filter((t) => t.region === region && !t.provisional && (!grade || t.grade === grade));
      const rated = teams.filter((t) => t.value != null);
      return {
        region, events: s.events, matches: s.matches, avgAlliance: s.avgAlliance, avgWinning: s.avgWinning, avgMargin: s.avgMargin, avgTotal: s.avgTotal,
        tie: share(s.ties, s.matches), upset: share(s.playoffs.upsets, s.playoffs.decided), topAlliance: s.top.singleScore[0]?.score ?? null,
        teams: teams.length, avgRating: rated.length ? rated.reduce((a, t) => a + t.value!, 0) / rated.length : null,
      };
    }).filter((r) => r.matches > 0);
  }, [data.files, picked.join('|'), core, grade]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = [...rows].sort((a, b) => {
    const x = a[sort.key] as number | null, y = b[sort.key] as number | null, m = sort.dir === 'asc' ? 1 : -1;
    if (x == null && y == null) return a.region.localeCompare(b.region);
    if (x == null) return 1; if (y == null) return -1;
    return m * (x - y) || a.region.localeCompare(b.region);
  });
  const best = (k: keyof Row) => { const v = rows.map((r) => r[k] as number | null).filter((x): x is number => x != null); return v.length > 1 ? Math.max(...v) : null; };
  const th = (c: typeof COLS[number]) => <Th key={c.key} right info={c.tip} sort={{ active: sort.key === c.key, dir: sort.dir, onClick: () => setSort((p) => ({ key: c.key, dir: p.key === c.key && p.dir === 'desc' ? 'asc' : 'desc' })) }}>{c.label}</Th>;

  return (
    <>
      <div className="filters">
        <RegionPicker regions={regions} picked={picked} onChange={onPick} />
        <span className="muted" style={{ fontSize: 13 }}>{COPY.statsCompareHint}</span>
      </div>
      {!picked.length && <EmptyState>{COPY.statsComparePick}</EmptyState>}
      {loading && (
        <div className="card" role="status" style={{ marginBottom: 12 }}>
          <div>Loaded {data.done} of {data.total} events</div>
          <div className="chance-bar" style={{ marginTop: 8, height: 8 }}><i style={{ width: `${(data.done / data.total) * 100}%` }} /></div>
        </div>
      )}
      {!loading && picked.length > 0 && !rows.length && <EmptyState>{COPY.statsNoMatches}</EmptyState>}
      {rows.length > 0 && (
        <>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><Th>Region</Th>{COLS.map(th)}</tr></thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.region}><td><b>{r.region}</b></td>
                  {COLS.map((c) => { const v = r[c.key] as number | null; return <td key={c.key} className={`r num ${v != null && v === best(c.key) ? 'best' : ''}`}>{c.fmt(v)}</td>; })}</tr>
              ))}
            </tbody>
          </table></div>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>{COPY.statsCompareNote}</p>
        </>
      )}
    </>
  );
}
