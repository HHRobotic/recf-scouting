import { Fragment, useMemo, useState } from 'react';
import { SITE_NAME } from '../config/constants';
import { COPY } from '../config/copy';
import { Link } from 'react-router-dom';
import { FEATURES } from '../config/features';
import { FilterBar, gradeName } from '../components/Filters';
import { Histogram, Scatter } from '../components/charts';
import { TeamLink } from '../components/team';
import { EmptyState, ErrorState, InfoTip, TableSkeleton, Tip } from '../components/ui';
import { useData } from '../data/DataContext';
import type { SoloRow } from '../data/types';
import { downloadCsv, nf } from '../lib/format';
import { useIsMobile, useTitle } from '../lib/hooks';
import { useFilters } from '../lib/useFilters';
import { gradeShort, naturalCompare } from '../data/derive';
import { FreshnessBadge } from '../components/Layout';

type SortKey = 'rank' | 'team' | 'region' | 'score' | 'coding' | 'driving';
const SORTS: Record<SortKey, { label: string; dir: 'asc' | 'desc'; get: (s: SoloRow) => number | string }> = {
  rank: { label: 'Rank', dir: 'asc', get: (s) => s.rank },
  team: { label: 'Team', dir: 'asc', get: (s) => s.team },
  region: { label: 'Region', dir: 'asc', get: (s) => s.eventRegion || '\uffff' },
  score: { label: 'Combined', dir: 'desc', get: (s) => s.score },
  coding: { label: 'Coding', dir: 'desc', get: (s) => s.coding },
  driving: { label: 'Driving', dir: 'desc', get: (s) => s.driving },
};

function Breakdown({ s }: { s: SoloRow }) {
  const rows = [
    { l: 'Best', r: s.score, ev: s.event ?? COPY.soloNameMissing, c: s.coding, d: s.driving, none: '' },
    { l: '2nd best', ev: s.event2, c: s.coding2, d: s.driving2, none: COPY.soloNoSecond },
    { l: '3rd best', ev: s.event3, c: s.coding3, d: s.driving3, none: COPY.soloNoThird },
  ];
  return (
    <table className="subtbl">
      <thead><tr><th>Result</th><th>Event</th><th>Coding</th><th>Driving</th><th>Combined</th></tr></thead>
      <tbody>
        {rows.map((r) => {
          const missing = r.c == null && r.d == null;
          return (
            <tr key={r.l}>
              <td>{r.l}</td>
              {missing ? <td colSpan={4} className="muted" style={{ textAlign: 'left' }}>{r.none}</td> : (<>
                <td className={r.ev && r.ev !== COPY.soloNameMissing ? '' : 'muted'} style={{ textAlign: 'left' }}>{r.ev ?? COPY.soloNameMissing}</td>
                <td>{r.c ?? '\u2014'}</td><td>{r.d ?? '\u2014'}</td><td>{(r.c ?? 0) + (r.d ?? 0)}</td>
              </>)}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function SoloCard({ s, index, tied, max }: { s: SoloRow; index: number; tied: boolean; max: number }) {
  return (
    <div className="tcard">
      <div className="tcard-top">
        <span className="muted num" style={{ width: 34 }} title="Official rank">{s.rank}{tied && <span title={COPY.soloTieTip}> T</span>}</span>
        <div style={{ flex: 1, minWidth: 0 }}><TeamLink code={s.team} className="teamlink"><span className="teamcell"><span className="code">{s.team}</span><span className="nm">{s.name}</span></span></TeamLink></div>
        {s.grade && <span className="gchip">{gradeShort(s.grade)}</span>}
        <b className="num" style={{ fontSize: 24 }}>{s.score}</b>
      </div>
      <div className="split" role="img" aria-label={`Coding ${s.coding}, driving ${s.driving}`} style={{ width: `${(s.score / max) * 100}%`, marginTop: 8 }}><i className="c" style={{ width: `${(s.coding / s.score) * 100}%` }} /><i className="d" style={{ width: `${(s.driving / s.score) * 100}%` }} /></div>
      <div className="tcard-stats"><span>Coding <b>{s.coding}</b></span><span>Driving <b>{s.driving}</b></span><span className="muted">#{index + 1} in this list</span></div>
      <details>
        <summary>Best, 2nd and 3rd results</summary>
        <div className="kv"><span>Region</span><span>{s.eventRegion || '\u2014'}</span><span>Best event</span><span>{s.event ?? '\u2014'}</span></div>
        <Breakdown s={s} />
      </details>
    </div>
  );
}

export function Solo() {
  useTitle(`Solo Standings | ${SITE_NAME}`);
  const { status, core, error, retry } = useData();
  const regions = useMemo(() => {
    const m = new Map<string, number>();
    core?.solo.forEach((s) => s.eventRegion && m.set(s.eventRegion, (m.get(s.eventRegion) ?? 0) + 1));
    return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  }, [core]);
  const f = useFilters(useMemo(() => new Set(regions.map((r) => r.name)), [regions]));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const mobile = useIsMobile();
  const [shown, setShown] = useState(40);
  const view = mobile ? 'cards' : (f.get('view') ?? 'table');
  const sortKey = (f.get('sort') ?? 'rank') as SortKey;
  const sortDir = (f.get('dir') as 'asc' | 'desc' | null) ?? SORTS[sortKey].dir;

  const rows = useMemo(() => {
    const q = f.qLive.trim().toLowerCase();
    const m = sortDir === 'asc' ? 1 : -1;
    const get = SORTS[sortKey].get;
    return (core?.solo ?? [])
      .filter((s) => (!f.region || s.eventRegion === f.region) && (!f.grade || s.grade === gradeName(f.grade)) && (!q || s.team.toLowerCase().startsWith(q.replace(/\s+/g, '')) || s.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        const x = get(a), y = get(b);
        const c = typeof x === 'string' || typeof y === 'string' ? naturalCompare(String(x), String(y)) : (x as number) - (y as number);
        return m * c || a.rank - b.rank || naturalCompare(a.team, b.team); // ties keep the official order
      });
  }, [core, f.region, f.grade, f.qLive, sortKey, sortDir]);
  const tieRanks = useMemo(() => { const c = new Map<number, number>(); core?.solo.forEach((s) => c.set(s.rank, (c.get(s.rank) ?? 0) + 1)); return c; }, [core]);

  if (status === 'loading') return <TableSkeleton />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;

  const max = Math.max(1, ...core.solo.map((s) => s.score));
  const n = rows.length;
  const stats = [
    ['Solo ranked teams', nf(n)],
    ['Highest combined', nf(n ? Math.max(...rows.map((r) => r.score)) : null)],
    ['Average combined', nf(n ? rows.reduce((a, r) => a + r.score, 0) / n : null, 1)],
    ['Highest coding', nf(n ? Math.max(...rows.map((r) => r.coding)) : null)],
    ['Highest driving', nf(n ? Math.max(...rows.map((r) => r.driving)) : null)],
    ['No coding', n ? `${Math.round((rows.filter((r) => r.coding === 0).length / n) * 100)}%` : '\u2014'],
  ];
  const onSort = (k: SortKey) => f.set(k === sortKey ? { sort: k, dir: sortDir === 'asc' ? 'desc' : 'asc' } : { sort: k, dir: SORTS[k].dir });
  const SortTh = ({ k, right }: { k: SortKey; right?: boolean }) => (
    <th className={right ? 'r' : ''} aria-sort={sortKey === k ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => onSort(k)}>{SORTS[k].label}{sortKey === k && <span className="arrow" aria-hidden="true"> {sortDir === 'asc' ? '\u25B2' : '\u25BC'}</span>}</button>
    </th>
  );
  const exportCsv = () => downloadCsv('recf-scouting-solo-standings.csv',
    ['Row', 'Rank', 'Team', 'Name', 'Region', 'Grade', 'Combined', 'Coding', 'Driving', 'Best event', '2nd coding', '2nd driving', '2nd event', '3rd coding', '3rd driving', '3rd event'],
    rows.map((r, i) => [i + 1, r.rank, r.team, r.name, r.eventRegion, r.grade ?? '', r.score, r.coding, r.driving, r.event ?? '', r.coding2 ?? '', r.driving2 ?? '', r.event2 ?? '', r.coding3 ?? '', r.driving3 ?? '', r.event3 ?? '']));
  const toggle = (c: string) => setOpen((s) => { const x = new Set(s); x.has(c) ? x.delete(c) : x.add(c); return x; });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{COPY.soloTitle} <InfoTip text={COPY.soloHow} label="How this is ranked" /></h1>
          <p>{COPY.soloIntro}</p>
        </div>
        <FreshnessBadge />
      </div>
      <div className="stat-row">{stats.map(([l, v]) => <div className="stat" key={l}><div className="v">{v}</div><div className="l">{l}</div></div>)}</div>
      <FilterBar regions={regions} region={f.region} onRegion={f.setRegion} grade={f.grade} onGrade={f.setGrade} showGrade={core.solo.some((s) => s.grade)} q={f.q} onQ={f.setQ} onReset={() => f.reset()} hideReset />
      {/* Same layout as Ratings: sort controls on the left (cards only), view / export / reset in a fixed group on the right. */}
      <div className="toolbar">
        <div className="tool-left">
          {view === 'cards' && <>
            <label className="muted" htmlFor="solosort">Sort by</label>
            <select id="solosort" className="select" value={sortKey} onChange={(e) => f.set({ sort: e.target.value, dir: SORTS[e.target.value as SortKey].dir })}>
              {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
            </select>
            <button type="button" className="btn" onClick={() => f.set({ dir: sortDir === 'asc' ? 'desc' : 'asc' })} aria-label="Reverse sort order">{sortDir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </>}
        </div>
        <div className="tool-right">
          {!mobile && <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === 'table'} onClick={() => f.set({ view: 'table' })}>Table</button>
            <button aria-pressed={view === 'cards'} onClick={() => f.set({ view: 'cards' })}>Cards</button>
          </div>}
          <button type="button" className="btn" onClick={exportCsv}>Export CSV</button>
          <button type="button" className="btn ghost" onClick={() => f.reset()}>Reset filters</button>
        </div>
      </div>

      {!rows.length ? <EmptyState action={<button className="btn primary" onClick={() => f.reset()}>Reset filters</button>}>{COPY.emptyTeams}</EmptyState> : view === 'cards' ? (
        <>
          <div className="tcards">{rows.slice(0, shown).map((s, i) => <SoloCard key={s.team} s={s} index={i} tied={(tieRanks.get(s.rank) ?? 0) > 1} max={max} />)}</div>
          {shown < rows.length && <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}><button className="btn" onClick={() => setShown((x) => x + 80)}>Show more ({rows.length - shown} left)</button></div>}
        </>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr>
              <th className="r">#</th>
              {(['rank', 'team', 'region'] as SortKey[]).map((k) => <SortTh key={k} k={k} right={k === 'rank'} />)}
              <th>Grade</th>
              {(['score', 'coding', 'driving'] as SortKey[]).map((k) => <SortTh key={k} k={k} right />)}
              <th style={{ minWidth: 140 }}>Split</th><th>Event</th>
            </tr></thead>
            <tbody>
              {rows.map((s, i) => {
                const isOpen = open.has(s.team);
                const tied = (tieRanks.get(s.rank) ?? 0) > 1;
                return (
                  <Fragment key={s.team}>
                    <tr className={`click ${isOpen ? 'expanded' : ''}`} onClick={() => toggle(s.team)} aria-expanded={isOpen}>
                      <td className="r muted num">{i + 1}</td>
                      <td className="r num">{s.rank}{tied && <Tip text={COPY.soloTieTip}><span className="muted"> T</span></Tip>}</td>
                      <td><TeamLink code={s.team} className="teamlink"><span className="teamcell"><span className="code">{s.team}</span><span className="nm">{s.name}</span></span></TeamLink></td>
                      <td className="muted">{s.eventRegion || '\u2014'}</td>
                      <td>{s.grade && <span className="gchip">{gradeShort(s.grade)}</span>}</td>
                      <td className="r num" style={{ fontWeight: 650, fontSize: 16 }}>{s.score}</td>
                      <td className="r num">{s.coding}</td><td className="r num">{s.driving}</td>
                      <td><div className="split" role="img" aria-label={`Coding ${s.coding}, driving ${s.driving}`} style={{ width: `${(s.score / max) * 100}%` }}><i className="c" style={{ width: `${(s.coding / s.score) * 100}%` }} /><i className="d" style={{ width: `${(s.driving / s.score) * 100}%` }} /></div></td>
                      <td className="muted">{s.eventId && s.event && FEATURES.events ? <Link to={`/event/${s.eventId}`} className="teamlink" onClick={(e) => e.stopPropagation()}>{s.event}</Link> : s.event ?? '\u2014'}</td>
                    </tr>
                    {isOpen && <tr className="expanded"><td /><td colSpan={9}><Breakdown s={s} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: 12.5, margin: '8px 0 0' }}><Tip text={COPY.soloDataNote}>About this data</Tip></p>

      {rows.length > 0 && (
        <div className="two-col" style={{ marginTop: 18 }}>
          <div className="card"><h3 style={{ marginBottom: 8 }}>Combined scores</h3><Histogram values={rows.map((r) => r.score)} label="Distribution of combined scores" /></div>
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>Coding and driving</h3>
            <Scatter pts={rows.map((r) => ({ team: r.team, x: r.coding, y: r.driving }))} />
            <div className="legend" style={{ marginTop: 6 }}><span><i style={{ background: 'var(--secondary)' }} />Coding</span><span><i style={{ background: 'var(--tie)' }} />Driving</span></div>
          </div>
        </div>
      )}
    </>
  );
}
