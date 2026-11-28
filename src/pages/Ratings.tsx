import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PAGE_SIZE_CARDS, SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { RATINGS_COLS, activeMetric, activeMetricLabel, colLabel, colsForPreset, compareRows, viewCols, type ColCtx } from '../config/columns';
import { DataGrid, type GridCol } from '../components/DataGrid';
import { Drawer } from '../components/Drawer';
import { FilterBar, gradeName } from '../components/Filters';
import { GradeChip, TeamCell, TeamLink, ValueBadge } from '../components/team';
import { EmptyState, ErrorState, InfoTip, TableSkeleton } from '../components/ui';
import { normCode } from '../data/derive';
import { useData } from '../data/DataContext';
import type { Team } from '../data/types';
import { downloadCsv, nf, pct, record } from '../lib/format';
import { useIsMobile, useTitle } from '../lib/hooks';
import { prefsStore } from '../lib/store';
import { useFilters } from '../lib/useFilters';
import { FreshnessBadge } from '../components/Layout';
import { COMPARE_MAX } from '../config/constants';

function TeamCard({ t, ctx }: { t: Team; ctx: ColCtx }) {
  const rank = ctx.rankMap.get(normCode(t.team));
  return (
    <div className="tcard">
      <div className="tcard-top">
        <span className="muted num" style={{ width: 28 }}>{rank ?? '\u2014'}</span>
        <div style={{ flex: 1, minWidth: 0 }}><TeamCell t={t} star /></div>
        <GradeChip grade={t.grade} />
        <ValueBadge value={t.value} size="m" />
      </div>
      <div className="tcard-stats">
        <span>TrueSkill <b>{nf(t.tsRating, 1)}</b></span><span>Elo <b>{nf(t.adjRating)}</b></span><span>{record(t.wins, t.losses, t.ties)} <b>{pct(t.winPct)}</b></span>
      </div>
      <details>
        <summary>All stats</summary>
        <div className="kv">
          <span>Region</span><span>{t.region}</span><span>Events / Matches</span><span>{t.events} / {t.matches}</span>
          <span>CCWM</span><span>{nf(t.ccwmAvg)}</span><span>OPR</span><span>{nf(t.oprAvg)}</span><span>DPR (lower is better)</span><span>{nf(t.dprAvg)}</span>
          <span>Solo combined</span><span>{t.score != null ? `${t.score} (${t.coding} coding, ${t.driving} driving)` : '\u2014'}</span><span>Raw Elo</span><span>{nf(t.rating)}</span>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <label className="check"><input type="checkbox" checked={ctx.selected.has(t.team)} onChange={() => ctx.toggle(t.team)} /> Compare</label>
          <span className="spacer" /><TeamLink code={t.team} className="btn sm">Open team page</TeamLink>
        </div>
      </details>
    </div>
  );
}

export function Ratings() {
  useTitle(`Ratings | ${SITE_NAME}`);
  const { status, core, error, retry } = useData();
  const nav = useNavigate();
  const mobile = useIsMobile();
  const prefs = prefsStore.useValue();
  const regionSet = useMemo(() => new Set(core?.regions.map((r) => r.name) ?? []), [core]);
  const f = useFilters(regionSet);
  const [drawer, setDrawer] = useState<Team | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE_SIZE_CARDS);
  const [colMenu, setColMenu] = useState(false);

  const view = f.get('view') ?? (mobile ? 'cards' : 'table');
  const sortKey = f.get('sort') ?? 'ts';
  const sortDir = (f.get('dir') as 'asc' | 'desc' | null) ?? (RATINGS_COLS.find((c) => c.key === sortKey)?.defaultDir ?? 'desc');
  const hideProv = f.get('hideProv') === '1';
  const metric = activeMetric(sortKey);

  const rows = useMemo(() => {
    if (!core) return [];
    const q = f.qLive.trim().toLowerCase(), qc = q.replace(/\s+/g, '');
    const filtered = core.teams.filter((t) =>
      (!f.region || t.region === f.region) && (!f.grade || t.grade === gradeName(f.grade)) && (!hideProv || !t.provisional) &&
      (!q || t.team.toLowerCase().startsWith(qc) || t.name.toLowerCase().includes(q)));
    return compareRows(filtered, sortKey, sortDir);
  }, [core, f.region, f.grade, f.qLive, hideProv, sortKey, sortDir]);

  const toggle = useCallback((code: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(code)) n.delete(code); else if (n.size < COMPARE_MAX) n.add(code);
    return n;
  }), []);

  if (status === 'loading') return <TableSkeleton />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;

  const ctx: ColCtx = { core, rankMap: core.overall(metric), rankLabel: `${activeMetricLabel(sortKey)} rank`, selected, toggle };
  const cols = colsForPreset(prefs.preset, prefs.cols);
  // Each column is at least as wide as its longest header word, so a header can wrap but never cut a word.
  // Small columns (grade, win%, counts, rank) stop there; all the others share the remaining width equally.
  const headWidth = (c: typeof cols[number]) => {
    const longest = Math.max(...colLabel(c, ctx).split(/\s+/).map((w) => w.length));
    return Math.max(c.width, Math.ceil(longest * 6.4) + 16);
  };
  const gridCols: GridCol<Team>[] = cols.map((c) => ({
    key: c.key, header: colLabel(c, ctx), minWidth: headWidth(c), fixed: c.fixed, align: c.align, sticky: c.sticky, sortable: !!c.sort,
    tip: c.tip ? <InfoTip text={c.tip} label={`About ${colLabel(c, ctx)}`} /> : undefined,
    render: (t, i) => c.cell(t, i, ctx),
  }));
  const onSort = (k: string) => {
    const def = RATINGS_COLS.find((c) => c.key === k)?.defaultDir ?? 'desc';
    f.set(k === sortKey ? { dir: sortDir === 'asc' ? 'desc' : 'asc', sort: k } : { sort: k, dir: def });
  };
  const exportCsv = () => {
    const ex = RATINGS_COLS.filter((c) => c.csv && (c.key === 'name' || cols.some((x) => x.key === c.key)));
    downloadCsv('recf-scout-ratings.csv', ex.map((c) => c.csvLabel ?? colLabel(c, ctx)), rows.map((t, i) => ex.map((c) => c.csv!(t, i, ctx))));
  };
  const resetAll = () => { setSelected(new Set()); f.reset({ hideProv: null } as any); };
  const open = (t: Team) => (FEATURES.ratingsRowDrawer ? setDrawer(t) : nav(`/team/${encodeURIComponent(t.team)}`, { state: { from: location.pathname + location.search, label: 'Ratings' } }));

  return (
    <>
      <div className="page-head">
        <div><h1>{COPY.ratingsTitle}</h1><p>{COPY.ratingsIntro}</p></div>
        <div className="row wrap"><span className="muted">{nf(rows.length)} of {nf(core.teams.length)} teams</span><FreshnessBadge /></div>
      </div>
      <FilterBar regions={core.regions} region={f.region} onRegion={f.setRegion} grade={f.grade} onGrade={f.setGrade} showGrade={core.hasGrades} q={f.q} onQ={f.setQ} onReset={resetAll} hideReset>
        <label className="check"><input type="checkbox" checked={hideProv} onChange={(e) => f.set({ hideProv: e.target.checked ? '1' : null })} /> Hide provisional teams</label>
      </FilterBar>
      {/* The right-hand group never moves. The table-only controls on the left are hidden, not removed, in Cards view. */}
      <div className="toolbar">
        <div className={`tool-left ${view === 'table' ? '' : 'inactive'}`} aria-hidden={view !== 'table'}>
          <select className="select" aria-label="Column preset" tabIndex={view === 'table' ? 0 : -1} value={prefs.preset} onChange={(e) => prefsStore.set((p) => ({ ...p, preset: e.target.value, cols: null }))}>
            <option value="basic">Basic</option><option value="advanced">Advanced</option><option value="all">All</option>{prefs.preset === 'custom' && <option value="custom">Custom</option>}
          </select>
          <div className="pop-wrap">
            <button className="btn" tabIndex={view === 'table' ? 0 : -1} aria-expanded={colMenu} onClick={() => setColMenu((o) => !o)}>Columns</button>
            {colMenu && view === 'table' && (
              <div className="pop" style={{ minWidth: 200 }}>
                {viewCols.filter((c) => c.key !== 'n' && c.key !== 'team').map((c) => (
                  <label key={c.key} className="check" style={{ display: 'flex', padding: '4px 6px' }}>
                    <input type="checkbox" checked={cols.some((x) => x.key === c.key)} onChange={(e) => {
                      const cur = cols.map((x) => x.key);
                      const next = e.target.checked ? [...cur, c.key] : cur.filter((k) => k !== c.key);
                      prefsStore.set((p) => ({ ...p, preset: 'custom', cols: next }));
                    }} /> {colLabel(c, ctx)}
                  </label>
                ))}
              </div>
            )}
          </div>
          <label className="check"><input type="checkbox" tabIndex={view === 'table' ? 0 : -1} checked={prefs.compact} onChange={(e) => prefsStore.set((p) => ({ ...p, compact: e.target.checked }))} /> Compact rows</label>
        </div>
        <div className="tool-right">
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === 'table'} onClick={() => f.set({ view: 'table' })}>Table</button>
            <button aria-pressed={view === 'cards'} onClick={() => f.set({ view: 'cards' })}>Cards</button>
          </div>
          <button className="btn" onClick={exportCsv}>Export CSV</button>
          <button type="button" className="btn ghost" onClick={resetAll}>Reset filters</button>
        </div>
      </div>

      {!rows.length ? (
        <EmptyState action={<button className="btn primary" onClick={resetAll}>Reset filters</button>}>{COPY.emptyTeams}</EmptyState>
      ) : view === 'table' ? (
        <DataGrid label={`${VALUE_LABEL} ratings`} cols={gridCols} rows={rows} rowKey={(t) => t.team} density={prefs.compact ? 'compact' : 'comfy'} sortKey={sortKey} sortDir={sortDir} onSort={onSort} selected={selected} onRowClick={open} />
      ) : (
        <>
          <div className="row wrap" style={{ marginBottom: 8 }}>
            <label className="muted" htmlFor="sortsel">Sort by</label>
            <select id="sortsel" className="select" value={sortKey} onChange={(e) => f.set({ sort: e.target.value, dir: RATINGS_COLS.find((c) => c.key === e.target.value)?.defaultDir ?? 'desc' })}>
              {viewCols.filter((c) => c.sort).map((c) => <option key={c.key} value={c.key}>{colLabel(c, ctx)}</option>)}
            </select>
            <button className="btn sm" onClick={() => f.set({ dir: sortDir === 'asc' ? 'desc' : 'asc' })} aria-label="Reverse sort order">{sortDir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </div>
          <div className="tcards">{rows.slice(0, shown).map((t) => <TeamCard key={t.team} t={t} ctx={ctx} />)}</div>
          {shown < rows.length && <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}><button className="btn" onClick={() => setShown((s) => s + PAGE_SIZE_CARDS * 2)}>Show more ({nf(rows.length - shown)} left)</button></div>}
        </>
      )}

      {selected.size > 0 && FEATURES.compare && (
        <div className="compare-bar" role="status">
          <span>Compare ({selected.size})</span>
          <button className="btn sm primary" disabled={selected.size < 2} onClick={() => nav(`/compare?teams=${[...selected].join(',')}`)}>Compare</button>
          <button className="btn sm ghost" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}
      {drawer && <Drawer team={drawer} core={core} onClose={() => setDrawer(null)} onCompare={(c) => { toggle(c); setDrawer(null); }} />}
    </>
  );
}
