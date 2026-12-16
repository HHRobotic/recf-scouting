import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PAGE_SIZE_CARDS, SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { RATINGS_COLS, activeMetric, activeMetricLabel, colLabel, colsForPreset, compareRows, showRawElo, viewCols, type ColCtx, type RatingsCol } from '../config/columns';
import { DataGrid, type GridCol } from '../components/DataGrid';
import { Drawer } from '../components/Drawer';
import { FilterBar, gradeName } from '../components/Filters';
import { GradeChip, TeamCell, TeamLink, ValueBadge } from '../components/team';
import { EmptyState, ErrorState, InfoTip, TableSkeleton } from '../components/ui';
import { gradeShort, normCode } from '../data/derive';
import { useData } from '../data/DataContext';
import type { Team } from '../data/types';
import { downloadCsv, nf, pct, record } from '../lib/format';
import { useIsMobile, useTitle } from '../lib/hooks';
import { textWidth, useFontsReady } from '../lib/measure';

const ICON_PX = 20; // the (i) icon and its gap, always attached to the last word
const ARROW_PX = 14; // the sort arrow and its gap, kept free after a header's last word
const HEADER_PAD_PX = 12 + 8; // cell padding plus a safety margin for font hinting and zoom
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
  useTitle('RECF Achieve Team Ratings | RECF Scouting', 'Ratings and Elo rankings for RECF Achieve teams, based on match results and solo scores.');
  const { status, core, error, retry } = useData();
  const nav = useNavigate();
  const mobile = useIsMobile();
  useFontsReady(); // measure header text again once the real font has loaded
  const prefs = prefsStore.useValue();
  const regionSet = useMemo(() => new Set(core?.regions.map((r) => r.name) ?? []), [core]);
  const f = useFilters(regionSet);
  const [drawer, setDrawer] = useState<Team | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE_SIZE_CARDS);
  const [colMenu, setColMenu] = useState(false);
  const [wrapEl, setWrapEl] = useState<HTMLDivElement | null>(null);
  const [avail, setAvail] = useState(() => (typeof window === 'undefined' ? 1332 : window.innerWidth - 34));
  useEffect(() => {
    if (!wrapEl) return;
    const upd = () => setAvail(Math.floor(wrapEl.clientWidth) - 2); // minus the table border
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(wrapEl);
    return () => ro.disconnect();
  }, [wrapEl]);

  const view = mobile ? 'cards' : (f.get('view') ?? 'table'); // phones always get cards: a wide table is hard to read there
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

  const ctx: ColCtx = { core, rankMap: core.overall(metric), rankLabel: `${activeMetricLabel(sortKey)} rank`, selected, toggle, showRaw: showRawElo(prefs.preset, prefs.cols) };
  const chosen = colsForPreset(prefs.preset, prefs.cols);
  // A header word must never be cut off, so each column is at least as wide as its longest word as the browser really draws it
  // (measured, not estimated), plus room for the sort arrow after the last word and a safety margin. A header may wrap
  // between words or drop its info icon to a second line, but a word is never squeezed.
  const headWidth = (c: RatingsCol) => {
    const words = colLabel(c, ctx).split(/\s+/).filter(Boolean);
    const longest = Math.max(...words.map((w) => textWidth(w)));
    const deco = (c.sort ? ARROW_PX : 0) + (c.tip ? ICON_PX : 0);
    const withDeco = textWidth(c.align === 'right' ? words[0] ?? '' : words[words.length - 1] ?? '') + deco; // the word kept together with the arrow and icon
    return Math.max(c.width, Math.ceil(Math.max(longest, withDeco)) + HEADER_PAD_PX);
  };
  // Not enough room? Fold columns together instead of scrolling: first Win% goes under W-L-T, then Grade goes next to Region.
  const widthOf = (list: RatingsCol[]) => list.reduce((sum, c) => sum + headWidth(c), 0);
  const fold = (level: number): RatingsCol[] => chosen.flatMap((c): RatingsCol[] => {
    if (level >= 1 && c.key === 'winPct') return [];
    if (level >= 2 && c.key === 'grade') return [];
    if (level >= 1 && c.key === 'record' && chosen.some((x) => x.key === 'winPct')) {
      return [{ ...c, tip: COPY.foldWinTip, cell: (t: Team) => <span className="rec">{record(t.wins, t.losses, t.ties)}<span className="subtext">{pct(t.winPct)} win</span></span> }];
    }
    if (level >= 2 && c.key === 'region' && chosen.some((x) => x.key === 'grade')) {
      return [{ ...c, cell: (t: Team) => <span>{t.region}{t.grade && <span className="gchip" style={{ marginLeft: 6 }}>{gradeShort(t.grade)}</span>}</span> }];
    }
    return [c];
  });
  const level: number = widthOf(chosen) <= avail ? 0 : widthOf(fold(1)) <= avail ? 1 : 2;
  const cols: RatingsCol[] = level === 0 ? chosen : fold(level);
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
    const ex = RATINGS_COLS.filter((c) => c.csv && (c.key === 'name' || (c.csvWith ? cols.some((x) => x.key === c.csvWith) : c.virtual ? ctx.showRaw : cols.some((x) => x.key === c.key))));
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
      {/* The right-hand group never moves, and the left slot holds the column controls (table) or the sort controls (cards). */}
      <div className="toolbar">
        {view === 'table' ? (
        <div className="tool-left">
          <select className="select" aria-label="Column preset" value={prefs.preset} onChange={(e) => prefsStore.set((p) => ({ ...p, preset: e.target.value, cols: null }))}>
            <option value="basic">Basic</option><option value="advanced">Advanced</option><option value="all">All</option>{prefs.preset === 'custom' && <option value="custom">Custom</option>}
          </select>
          <div className="pop-wrap">
            <button className="btn" aria-expanded={colMenu} onClick={() => setColMenu((o) => !o)}>Columns</button>
            {colMenu && (
              <div className="pop" style={{ minWidth: 200 }}>
                {[...viewCols.filter((c) => c.key !== 'n' && c.key !== 'team'), RATINGS_COLS.find((c) => c.key === 'rawElo')!].map((c) => (
                  <label key={c.key} className="check" style={{ display: 'flex', padding: '4px 6px' }}>
                    <input type="checkbox" checked={c.virtual ? ctx.showRaw : cols.some((x) => x.key === c.key)} onChange={(e) => {
                      const cur = [...cols.map((x) => x.key), ...(ctx.showRaw ? ['rawElo'] : [])];
                      const next = e.target.checked ? [...cur, c.key] : cur.filter((k) => k !== c.key);
                      prefsStore.set((p) => ({ ...p, preset: 'custom', cols: next }));
                    }} /> {colLabel(c, ctx)}
                  </label>
                ))}
              </div>
            )}
          </div>
          <label className="check"><input type="checkbox" checked={prefs.compact} onChange={(e) => prefsStore.set((p) => ({ ...p, compact: e.target.checked }))} /> Compact rows</label>
        </div>
        ) : (
        <div className="tool-left">
          <label className="muted" htmlFor="sortsel">Sort by</label>
          <select id="sortsel" className="select" value={sortKey} onChange={(e) => f.set({ sort: e.target.value, dir: RATINGS_COLS.find((c) => c.key === e.target.value)?.defaultDir ?? 'desc' })}>
            {viewCols.filter((c) => c.sort).map((c) => <option key={c.key} value={c.key}>{colLabel(c, ctx)}</option>)}
          </select>
          <button className="btn" onClick={() => f.set({ dir: sortDir === 'asc' ? 'desc' : 'asc' })} aria-label="Reverse sort order">{sortDir === 'asc' ? 'Ascending' : 'Descending'}</button>
        </div>
        )}
        <div className="tool-right">
          {!mobile && <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === 'table'} onClick={() => f.set({ view: 'table' })}>Table</button>
            <button aria-pressed={view === 'cards'} onClick={() => f.set({ view: 'cards' })}>Cards</button>
          </div>}
          <button className="btn" onClick={exportCsv}>Export CSV</button>
          <button type="button" className="btn ghost" onClick={resetAll}>Reset filters</button>
        </div>
      </div>

      {!rows.length ? (
        <EmptyState action={<button className="btn primary" onClick={resetAll}>Reset filters</button>}>{COPY.emptyTeams}</EmptyState>
      ) : view === 'table' ? (
        <div ref={setWrapEl}><DataGrid label={`${VALUE_LABEL} ratings`} cols={gridCols} rows={rows} rowKey={(t) => t.team} density={prefs.compact ? 'compact' : 'comfy'} sortKey={sortKey} sortDir={sortDir} onSort={onSort} selected={selected} onRowClick={open} /></div>
      ) : (
        <>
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
