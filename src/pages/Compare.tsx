import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { COMPARE_MAX, SITE_NAME, VALUE_LABEL, VALUE_PARTS } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { METRICS } from '../config/metrics';
import { GroupedBars, LineChart, type Series } from '../components/charts';
import { TeamInput } from '../components/TeamInput';
import { TeamCell, ValueBadge } from '../components/team';
import { EmptyState, ErrorState, Skeleton, Tip } from '../components/ui';
import { hasPoolMix, normCode } from '../data/derive';
import { useData } from '../data/DataContext';
import { loadTeamDetail } from '../data/load';
import type { Team, TeamDetail } from '../data/types';
import { nf, pct, record } from '../lib/format';
import { useParams2, useTitle } from '../lib/hooks';

export function Compare() {
  useTitle('Compare RECF Teams \| RECF Scouting',
    'Compare RECF robotics teams using ratings, performance statistics, and competition results.'
  );
  const { status, core, error, retry } = useData();
  const { get, set } = useParams2();
  const nav = useNavigate();
  const [add, setAdd] = useState('');
  const codes = (get('teams') ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  const teams = core ? (codes.map((c) => core.byCode.get(normCode(c))).filter(Boolean) as Team[]) : [];
  const [hist, setHist] = useState<Record<string, TeamDetail | null>>({});
  useEffect(() => { teams.forEach((t) => { if (!(t.team in hist)) loadTeamDetail(t.team).then((d) => setHist((h) => ({ ...h, [t.team]: d }))).catch(() => setHist((h) => ({ ...h, [t.team]: null }))); }); /* eslint-disable-next-line */ }, [teams.map((t) => t.team).join()]);

  if (status === 'loading') return <Skeleton h={40} n={6} />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;
  const setTeams = (l: string[]) => set({ teams: l.join(',') || null });

  const addTeam = (v: string) => {
    setAdd(v);
    const t = core.byCode.get(normCode(v));
    if (t && !teams.includes(t) && teams.length < COMPARE_MAX) { setTeams([...teams.map((x) => x.team), t.team]); setAdd(''); }
  };
  const rows: { label: string; tip?: string; get: (t: Team) => number | null; fmt: (v: number | null) => string; asc?: boolean }[] = [
    ...METRICS.map((m) => ({ label: m.label, tip: m.tip, get: m.get, fmt: (v: number | null) => nf(v, m.digits), asc: m.dir === 'asc' })),
    { label: 'Win%', tip: COPY.winTip, get: (t) => t.winPct, fmt: (v) => pct(v) },
    { label: 'Matches', get: (t) => t.matches, fmt: (v) => nf(v) },
    { label: 'Events', get: (t) => t.events, fmt: (v) => nf(v) },
    { label: 'Solo combined', get: (t) => t.score, fmt: (v) => nf(v) },
    { label: 'Coding', get: (t) => t.coding, fmt: (v) => nf(v) },
    { label: 'Driving', get: (t) => t.driving, fmt: (v) => nf(v) },
  ];
  const best = (r: typeof rows[number]) => {
    const vs = teams.map(r.get).filter((v): v is number => v != null);
    if (vs.length < 2) return null;
    return r.asc ? Math.min(...vs) : Math.max(...vs);
  };
  const histTeams = teams.filter((t) => hist[t.team]?.history?.length);
  const colors = ['var(--accent)', 'var(--text)', 'var(--secondary)', 'var(--text-muted)'];
  const series: Series[] = histTeams.map((t, i) => ({ key: t.team, label: t.team, color: colors[i % 4], pts: hist[t.team]!.history.map((h, k) => ({ x: k, y: h.tsMu != null && h.tsSigma != null ? h.tsMu - 3 * h.tsSigma : (null as unknown as number) })).filter((p) => p.y != null) }));

  return (
    <>
      <div className="page-head"><div><h1>Compare</h1><p>Up to {COMPARE_MAX} teams side by side.</p></div>
        {FEATURES.predictor && teams.length >= 2 && <button className="btn primary" onClick={() => nav(`/predict?red=${teams.slice(0, 2).map((t) => t.team).join(',')}&blue=${teams.slice(2, 4).map((t) => t.team).join(',')}`)}>Predict match</button>}</div>
      {teams.length < COMPARE_MAX && <div style={{ maxWidth: 360, marginBottom: 14 }}><TeamInput core={core} value={add} onChange={addTeam} label="Add a team" placeholder="Add a team by number" /></div>}
      {!teams.length ? <EmptyState>Add two or more teams to compare them.</EmptyState> : (<>
        {hasPoolMix(teams) && <p className="warns" role="alert" style={{ marginBottom: 10 }}>{COPY.poolWarningCompare}</p>}
        <div className="tbl-wrap"><table className="tbl fixed" style={{ minWidth: 104 + teams.length * 124 }}><colgroup><col className="c-label" style={{ width: 150 }} />{teams.map((t) => <col key={t.team} />)}</colgroup>
          <thead><tr><th />{teams.map((t) => <th key={t.team} style={{ verticalAlign: 'top' }}>
            <div className="stack" style={{ gap: 6 }}><TeamCell t={t} /><ValueBadge value={t.value} size="m" /><button className="btn sm ghost" onClick={() => setTeams(teams.filter((x) => x !== t).map((x) => x.team))}>Remove</button></div></th>)}</tr></thead>
          <tbody>
            {rows.map((r) => { const b = best(r); return (
              <tr key={r.label}><td className="muted">{r.tip ? <Tip text={r.tip}>{r.label}</Tip> : r.label}</td>
                {teams.map((t) => { const v = r.get(t); return <td key={t.team} className="num" style={v != null && v === b ? { fontWeight: 650, boxShadow: 'inset 0 -2px 0 var(--accent)' } : undefined}>{r.fmt(v)}{v != null && v === b ? <span className="sr-only"> (best)</span> : null}</td>; })}</tr>); })}
            <tr><td className="muted">W-L-T</td>{teams.map((t) => <td key={t.team} className="num">{record(t.wins, t.losses, t.ties)}</td>)}</tr>
          </tbody></table></div>
        <p className="muted" style={{ fontSize: 12.5, margin: '6px 0 14px' }}>The best value in each row is underlined. For DPR, lower is better.</p>
        <div className="two-col">
          <div className="card"><h3 style={{ marginBottom: 8 }}>{VALUE_LABEL} parts</h3>
            <GroupedBars labels={VALUE_PARTS.map((p) => p.label)} groups={teams.map((t) => ({ name: t.team, vals: VALUE_PARTS.map((p) => t[p.key]) }))} /></div>
          {series.length > 0 && <div className="card"><h3 style={{ marginBottom: 8 }}>TrueSkill over time</h3><LineChart series={series} xLabels={Array.from({ length: Math.max(...series.map((s) => s.pts.length)) }, (_, i) => `#${i + 1}`)} yLabel="TrueSkill after each event" />
            <div className="legend">{series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}</div></div>}
        </div></>)}
    </>
  );
}
