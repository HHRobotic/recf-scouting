import { ModelAccuracy } from '../components/ModelAccuracy';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { GRADE_OPTS, RegionSelect, gradeName } from '../components/Filters';
import { TeamLink } from '../components/team';
import { EmptyState, ErrorState, InfoTip, Segmented, TableSkeleton } from '../components/ui';
import { useData } from '../data/DataContext';
import { summarize, type StatMatch } from '../data/gameStats';
import { ROUND_TAG } from '../data/bracket';
import { useStatsFiles } from '../data/statsLoad';
import { nf } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { useFilters } from '../lib/useFilters';
import { RegionCompare } from '../components/RegionCompare';

const pctOf = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '\u2014');

function Entry({ m, big, note }: { m: StatMatch; big: string; note?: string }) {
  const Teams = ({ side }: { side: 'red' | 'blue' }) => <span className="mono">{m[side].teams.map((c, i) => <span key={c}>{i > 0 && ' '}<TeamLink code={c}>{c}</TeamLink></span>)}</span>;
  return (
    <li className="entry">
      <div className="entry-main">
        <span className="muted" style={{ fontSize: 12.5 }}><Link to={`/event/${m.eventId}`} className="teamlink">{m.eventName}</Link> {'\u00B7'} {m.name}{m.playoff ? ` (${ROUND_TAG[m.round] ?? 'playoff'})` : ''}</span>
        <span className="row wrap" style={{ gap: 6 }}>
          <span style={{ color: 'var(--side-red)' }}>Red</span><Teams side="red" /><b className="num">{m.red.score}</b>
          <span className="muted">vs</span>
          <span style={{ color: 'var(--side-blue)' }}>Blue</span><Teams side="blue" /><b className="num">{m.blue.score}</b>
        </span>
        {note && <span className="muted" style={{ fontSize: 12.5 }}>{note}</span>}
      </div>
      <b className="num entry-big">{big}</b>
    </li>
  );
}

function Top({ title, tip, children }: { title: string; tip?: string; children: React.ReactNode }) {
  return <div className="card"><h3 style={{ marginBottom: 8 }}>{title} {tip && <InfoTip text={tip} label={`About ${title}`} />}</h3><ol className="toplist">{children}</ol></div>;
}

export function Stats() {
  useTitle(
    'RECF Competition Statistics | RECF Scouting',
    'Analyze RECF competition statistics, team performance, and scoring trends.'
  );
  const { status, core, error, retry } = useData();
  const [allowAll, setAllowAll] = useState(false);
  const { events, listLoading, missing } = useStatsFiles([], false); // region list only
  const regions = useMemo(() => { const m = new Map<string, number>(); events.filter((e) => !e.isTest && e.matches > 0).forEach((e) => e.region && m.set(e.region, (m.get(e.region) ?? 0) + 1)); return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)); }, [events]);
  const f = useFilters(useMemo(() => new Set(regions.map((r) => r.name)), [regions]));
  const view = f.get('view') === 'compare' ? 'compare' : 'overview';
  const data = useStatsFiles(view === 'overview' && f.region ? [f.region] : [], view === 'overview' && allowAll);
  const grade = gradeName(f.grade) as 'High School' | 'Middle School' | '';
  const stats = useMemo(() => (core && data.files.length ? summarize(data.files, core, { grade: grade || null }) : null), [core, data.files, grade]);

  if (status === 'error') return <ErrorState onRetry={retry} detail={error} />;
  if (status === 'loading' || !core || listLoading) return <TableSkeleton />;
  if (missing) return <><div className="page-head"><h1>Stats</h1></div><EmptyState>{COPY.emptyEvents}</EmptyState></>;
  const picked = (f.get('regions') ?? '').split('|').filter((r) => regions.some((x) => x.name === r));
  const needChoice = view === 'overview' && !f.region && !allowAll;
  const loading = data.total > 0 && data.done < data.total;

  return (
    <>
      <div className="page-head"><div><h1>Stats</h1><p>{COPY.statsIntro}</p></div></div>
      <div className="filters">
        <Segmented label="View" value={view} options={[{ value: 'overview', label: 'Overview' }, { value: 'compare', label: 'Compare regions' }]} onChange={(v) => f.set({ view: v === 'compare' ? 'compare' : null })} />
        {view === 'overview' && <RegionSelect value={f.region} regions={regions} onChange={(v) => { f.setRegion(v); setAllowAll(false); }} />}
        {core.hasGrades && <Segmented label="Grade" value={f.grade} options={GRADE_OPTS} onChange={f.setGrade} />}
        <button type="button" className="btn ghost" onClick={() => { f.reset(); setAllowAll(false); }}>Reset filters</button>
      </div>

      {f.grade && <p className="muted" style={{ fontSize: 12.5, margin: '-4px 0 10px' }}>{COPY.statsGradeNote}</p>}

      <ModelAccuracy />
      {view === 'compare' && <RegionCompare regions={regions} core={core} grade={grade} picked={picked} onPick={(v) => f.set({ regions: v.join('|') || null })} />}

      {needChoice && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3>Pick a region, or look at everything</h3>
          <p className="muted" style={{ margin: '6px 0 12px' }}>{COPY.statsAllWarning(events.filter((e) => !e.isTest && e.matches > 0).length)}</p>
          <button className="btn primary" onClick={() => setAllowAll(true)}>Load all events</button>
        </div>
      )}

      {view === 'overview' && loading && (
        <div className="card" role="status" style={{ marginBottom: 12 }}>
          <div className="row"><span>Loaded {data.done} of {data.total} events</span></div>
          <div className="chance-bar" style={{ marginTop: 8, height: 8 }}><i style={{ width: `${(data.done / data.total) * 100}%` }} /></div>
        </div>
      )}

      {view === 'overview' && !needChoice && !loading && data.total === 0 && <EmptyState>{COPY.statsNoEvents}</EmptyState>}
      {view === 'overview' && !needChoice && !loading && data.total > 0 && stats && stats.matches === 0 && <EmptyState>{COPY.statsNoMatches}</EmptyState>}

      {view === 'overview' && stats && stats.matches > 0 && (
        <>
          <div className="stat-row">
            {([['Matches', nf(stats.matches)], ['Events', nf(stats.events)], ['Avg alliance score', nf(stats.avgAlliance, 1)], ['Avg winning score', nf(stats.avgWinning, 1)], ['Avg losing score', nf(stats.avgLosing, 1)], ['Avg winning margin', nf(stats.avgMargin, 1)], ['Avg total score', nf(stats.avgTotal, 1)], ['Ties', pctOf(stats.ties, stats.matches)]] as const).map(([l, v]) => <div className="stat" key={l}><div className="v">{v}</div><div className="l">{l}</div></div>)}
          </div>
          <div className="two-col" style={{ marginBottom: 14 }}>
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>Playoff upsets <InfoTip text={COPY.statsUpsetTip} label="About upsets" /></h3>
              {stats.playoffs.decided === 0 ? <span className="muted">No decided playoff matches yet.</span> : (
                <>
                  <p><b className="num" style={{ fontSize: 28 }}>{pctOf(stats.playoffs.upsets, stats.playoffs.decided)}</b> <span className="muted">of playoff matches were won by the lower seed ({stats.playoffs.upsets} of {stats.playoffs.decided}{stats.playoffs.ties ? `, ${stats.playoffs.ties} ties left out` : ''})</span></p>
                  <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl small"><thead><tr><th>Round</th><th className="r">Matches</th><th className="r">Upsets</th><th className="r">Rate</th></tr></thead><tbody>
                    {stats.playoffs.byRound.map((r) => <tr key={r.round}><td>{ROUND_TAG[r.round]}</td><td className="r num">{r.matches}</td><td className="r num">{r.upsets}</td><td className="r num">{pctOf(r.upsets, r.matches)}</td></tr>)}
                    <tr><td><b>Whole series</b></td><td className="r num">{stats.playoffs.seriesDecided}</td><td className="r num">{stats.playoffs.seriesUpsets}</td><td className="r num">{pctOf(stats.playoffs.seriesUpsets, stats.playoffs.seriesDecided)}</td></tr>
                  </tbody></table></div>
                </>
              )}
            </div>
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>Qualification and playoff scoring</h3>
              <div className="tbl-wrap"><table className="tbl small"><thead><tr><th /><th className="r">Matches</th><th className="r">Avg alliance score</th><th className="r">Red wins</th><th className="r">Blue wins</th></tr></thead><tbody>
                <tr><td>Qualification</td><td className="r num">{nf(stats.quals.matches)}</td><td className="r num">{nf(stats.quals.avgAlliance, 1)}</td><td className="r num">{pctOf(stats.quals.red, stats.quals.matches)}</td><td className="r num">{pctOf(stats.quals.blue, stats.quals.matches)}</td></tr>
                <tr><td>Playoffs</td><td className="r num">{nf(stats.playoffs.matches)}</td><td className="r num">{nf(stats.playoffs.avgAlliance, 1)}</td><td className="r num">{pctOf(stats.playoffs.decided - stats.playoffs.upsets, stats.playoffs.matches)}</td><td className="r num">{pctOf(stats.playoffs.upsets, stats.playoffs.matches)}</td></tr>
              </tbody></table></div>
            </div>
          </div>
          <div className="three-col">
            <Top title="Highest ranked matches" tip={COPY.statsCompetitiveTip(VALUE_LABEL)}>{stats.top.competitive.length ? stats.top.competitive.map((m, i) => <Entry key={`c${i}${m.eventId}${m.name}`} m={m} big={String(m.ratingSum)} note={`Combined ${VALUE_LABEL} of all four teams`} />) : <li className="muted">No matches with rated teams.</li>}</Top>
            <Top title="Highest scoring alliance">{stats.top.singleScore.map((x, i) => <Entry key={`s${i}${x.match.eventId}${x.match.name}`} m={x.match} big={String(x.score)} note={`${x.alliance === 'red' ? 'Red' : 'Blue'} alliance`} />)}</Top>
            <Top title="Highest total score">{stats.top.totalScore.map((m, i) => <Entry key={`t${i}${m.eventId}${m.name}`} m={m} big={String(m.total)} note="Red and blue combined" />)}</Top>
          </div>
        </>
      )}
    </>
  );
}
