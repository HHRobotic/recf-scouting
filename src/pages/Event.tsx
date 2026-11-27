import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { Delta, TeamCell, TeamLink, ValueBadge } from '../components/team';
import { Bracket } from '../components/Bracket';
import { EmptyState, ErrorState, Icon, Skeleton, Tabs } from '../components/ui';
import { gradeShort, normCode } from '../data/derive';
import { useData, useResource } from '../data/DataContext';
import { loadEvent } from '../data/load';
import type { EventDetail, EventMatch } from '../data/types';
import { fmtRange, nf, record } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { watchStore } from '../lib/store';
import { statusChip } from './Events';

const ROUND_NAME: Record<number, string> = { 2: 'Qualification', 6: 'Round of 16', 3: 'Quarterfinals', 4: 'Semifinals', 5: 'Finals' };
const ROUND_ORDER = [2, 6, 3, 4, 5];
type TabKey = 'standings' | 'matches' | 'playoffs' | 'teams' | 'solo';

/** Fallback when the RECF has not published rankings: work the order out from qualification results. */
function derivedStandings(d: EventDetail) {
  const m = new Map<string, { w: number; l: number; t: number }>();
  for (const x of d.matchList.filter((x) => x.round === 2 && x.scored && x.red.score != null && x.blue.score != null)) {
    for (const [mine, theirs, side] of [[x.red.score!, x.blue.score!, x.red], [x.blue.score!, x.red.score!, x.blue]] as const)
      for (const t of side.teams) {
        if (t.sitting) continue;
        const r = m.get(t.code) ?? { w: 0, l: 0, t: 0 };
        mine > theirs ? r.w++ : mine < theirs ? r.l++ : r.t++;
        m.set(t.code, r);
      }
  }
  return [...m].map(([team, r]) => ({ team, ...r, wp: 2 * r.w + r.t, n: r.w + r.l + r.t }))
    .sort((a, b) => b.wp - a.wp || b.w / (b.n || 1) - a.w / (a.n || 1) || a.team.localeCompare(b.team, undefined, { numeric: true }));
}

function MatchCard({ m, watch }: { m: EventMatch; watch: string[] }) {
  const win = m.scored && m.red.score != null && m.blue.score != null && m.red.score !== m.blue.score ? (m.red.score > m.blue.score ? 'red' : 'blue') : null;
  const al = (side: 'red' | 'blue') => {
    const s = m[side];
    return (
      <div className={`alliance ${side} ${win === side ? 'win' : ''}`}>
        <span className="side"><span>{side === 'red' ? 'Red' : 'Blue'}{win === side ? ' (winner)' : ''}</span><b className="num">{m.scored ? s.score ?? '\u2014' : '\u2014'}</b></span>
        {s.teams.map((t) => <span key={t.code} className={`tm ${watch.includes(t.code) ? 'watched' : ''}`}><TeamLink code={t.code}>{t.code}</TeamLink>{t.sitting ? ' (surrogate)' : ''}<Delta v={t.eloDelta} /></span>)}
      </div>
    );
  };
  return (
    <div className="mcard">
      <div className="mn"><b>{m.name || `Match ${m.matchnum}`}</b><span>{m.scheduled ? new Date(m.scheduled).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span>{!m.scored && <span className="chip">Scheduled</span>}</div>
      {al('red')}{al('blue')}
    </div>
  );
}

export function EventPage() {
  const { id = '' } = useParams();
  const { status, core, error, retry } = useData();
  const res = useResource(() => loadEvent(id), [id]);
  const [tab, setTab] = useState<TabKey | null>(null);
  const [round, setRound] = useState('');
  const [division, setDivision] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [tq, setTq] = useState('');
  const watch = watchStore.useValue();
  const d = res.data;
  useTitle(d ? `${d.name} | ${SITE_NAME}` : `Event | ${SITE_NAME}`);
  useEffect(() => { setTab(null); setDivision(''); setRound(''); }, [id]);
  const derived = useMemo(() => (d ? derivedStandings(d) : []), [d]);
  const teamCodes = useMemo(() => {
    const s = new Set<string>();
    d?.registered.forEach((t) => s.add(t.code));
    d?.matchList.forEach((m) => [...m.red.teams, ...m.blue.teams].forEach((t) => s.add(t.code)));
    d?.teamStats.forEach((t) => s.add(t.team));
    return [...s].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [d]);

  if (status === 'error') return <ErrorState onRetry={retry} detail={error} />;
  if (res.loading || status === 'loading') return <Skeleton h={40} n={6} />;
  if (res.error) return <ErrorState onRetry={res.retry} />;
  const back = <Link to="/events" className="back"><Icon name="chevL" size={16} />Back to Events</Link>;
  if (!d || !core) return <>{back}<EmptyState>{COPY.notFoundEvent}</EmptyState></>;

  const T = (c: string) => core.byCode.get(normCode(c));
  const reg = new Map(d.registered.map((t) => [t.code, t]));
  const multiDiv = d.divisions.length > 1;
  const rankings = d.rankings.filter((r) => !division || r.division === division);
  const hasRankings = d.rankings.length > 0;
  const hasBracket = d.matchList.some((m) => [3, 4, 5, 6].includes(m.round));
  const hasStandings = hasRankings || derived.length > 0;
  const hasMatches = d.matchList.some((m) => m.round !== 1);
  const rounds = ROUND_ORDER.filter((r) => d.matchList.some((m) => m.round === r));
  const matches = d.matchList.filter((m) => m.round !== 1 && (!round || String(m.round) === round) && (!division || m.division === division) &&
    (!mineOnly || [...m.red.teams, ...m.blue.teams].some((t) => watch.includes(t.code))) &&
    (!tq || [...m.red.teams, ...m.blue.teams].some((t) => t.code.toLowerCase().startsWith(tq.toLowerCase()))))
    .sort((a, b) => ROUND_ORDER.indexOf(a.round) - ROUND_ORDER.indexOf(b.round) || a.instance - b.instance || a.matchnum - b.matchnum);
  const dMap = new Map(derived.map((s) => [s.team, s]));
  const statMap = new Map(d.teamStats.map((s) => [s.team, s]));
  const soloSorted = [...d.solo].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
  const tabs: { key: TabKey; label: string }[] = [
    ...(hasStandings ? [{ key: 'standings' as const, label: 'Standings' }] : []), ...(hasMatches ? [{ key: 'matches' as const, label: 'Matches' }] : []),
    ...(hasBracket ? [{ key: 'playoffs' as const, label: 'Playoffs' }] : []), { key: 'teams' as const, label: d.ui === 'upcoming' ? 'Registered teams' : 'Teams' },
    ...(d.solo.length ? [{ key: 'solo' as const, label: 'Solo' }] : []),
  ];
  const active: TabKey = tab && tabs.some((t) => t.key === tab) ? tab : tabs[0].key;
  const divisionSelect = multiDiv && (
    <select className="select" aria-label="Division" value={division} onChange={(e) => setDivision(e.target.value)}>
      <option value="">All divisions</option>{d.divisions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const sorted = [...teamCodes].sort((a, b) => (T(b)?.value ?? -1) - (T(a)?.value ?? -1));

  return (
    <>
      {back}
      <div className="page-head"><div><div className="row wrap"><h1>{d.name}</h1>{statusChip(d)}</div>
        <p>{[fmtRange(d.start, d.end), [d.city, d.country].filter(Boolean).join(', '), d.region, d.teams ? `${d.teams} teams` : null].filter(Boolean).join(' \u00B7 ')}</p></div>
        {FEATURES.printSheet && teamCodes.length > 0 && <button className="btn no-print" onClick={() => window.print()} title={COPY.printHint}><Icon name="print" size={15} /> Print scouting sheet</button>}</div>
      <Tabs tabs={tabs} value={active} onChange={setTab} />

      {active === 'standings' && (
        <>
          {divisionSelect && <div className="filters">{divisionSelect}</div>}
          {hasRankings ? (
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th className="r">Rank</th><th>Team</th><th className="r">W-L-T</th><th className="r">WP</th><th className="r">AP</th><th className="r">SP</th><th className="r">{VALUE_LABEL}</th><th className="r">TrueSkill</th></tr></thead><tbody>
              {rankings.map((r) => { const t = T(r.team); return (
                <tr key={`${r.division}-${r.team}`} style={watch.includes(r.team) ? { boxShadow: 'inset 3px 0 0 var(--secondary)' } : undefined}>
                  <td className="r num">{r.rank ?? '\u2014'}</td><td>{t ? <TeamCell t={t} /> : <TeamLink code={r.team}>{r.team}</TeamLink>}</td>
                  <td className="r num">{record(r.wins ?? 0, r.losses ?? 0, r.ties ?? 0)}</td><td className="r num">{nf(r.wp)}</td><td className="r num">{nf(r.ap)}</td><td className="r num">{nf(r.sp)}</td>
                  <td className="r"><ValueBadge value={t?.value ?? null} /></td><td className="r num">{nf(t?.tsRating, 1)}</td></tr>); })}
            </tbody></table><p className="muted" style={{ fontSize: 12.5, padding: 10 }}>Official qualification rankings. WP is win points, AP is autonomous points, SP is strength of schedule points.</p></div>
          ) : (
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th className="r">#</th><th>Team</th><th className="r">W-L-T</th><th className="r">{VALUE_LABEL}</th><th className="r">TrueSkill</th></tr></thead><tbody>
              {derived.map((s, i) => { const t = T(s.team); return <tr key={s.team}><td className="r num muted">{i + 1}</td><td>{t ? <TeamCell t={t} /> : <TeamLink code={s.team}>{s.team}</TeamLink>}</td><td className="r num">{record(s.w, s.l, s.t)}</td><td className="r"><ValueBadge value={t?.value ?? null} /></td><td className="r num">{nf(t?.tsRating, 1)}</td></tr>; })}
            </tbody></table><p className="muted" style={{ fontSize: 12.5, padding: 10 }}>Official rankings are not published for this event, so the order is worked out from qualification results (2 points per win, 1 per tie).</p></div>
          )}
        </>
      )}

      {active === 'matches' && (<>
        <div className="filters">
          {divisionSelect}
          <select className="select" aria-label="Round" value={round} onChange={(e) => setRound(e.target.value)}><option value="">All rounds</option>{rounds.map((r) => <option key={r} value={r}>{ROUND_NAME[r]}</option>)}</select>
          <input className="input" placeholder="Team number" aria-label="Filter by team" value={tq} onChange={(e) => setTq(e.target.value)} />
          {FEATURES.watchlist && <label className="check"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> My watchlist</label>}
        </div>
        {matches.length ? <div className="mcards">{matches.map((m) => <MatchCard key={m.id} m={m} watch={watch} />)}</div> : <EmptyState>{COPY.emptyMatchesEvent}</EmptyState>}
      </>)}

      {active === 'playoffs' && <Bracket matches={d.matchList.filter((m) => !division || m.division === division)} />}

      {active === 'teams' && (teamCodes.length ? <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Team</th><th>Region</th><th className="r">{VALUE_LABEL}</th><th className="r">TrueSkill</th><th className="r">Elo</th><th className="r">At this event</th><th className="r">OPR</th><th className="r">DPR</th><th className="r">CCWM</th></tr></thead><tbody>
        {sorted.map((c) => { const t = T(c), r = reg.get(c), x = statMap.get(c), s = dMap.get(c), rk = d.rankings.find((k) => k.team === c);
          return <tr key={c}><td>{t ? <TeamCell t={t} star /> : <span className="teamcell"><span className="code">{c}</span><span className="nm">{r?.name}</span></span>}</td>
            <td className="muted">{r?.region ?? t?.region ?? '\u2014'} {(r?.grade ?? t?.grade) && <span className="gchip">{gradeShort(r?.grade ?? t?.grade ?? null)}</span>}</td>
            <td className="r"><ValueBadge value={t?.value ?? null} /></td><td className="r num">{nf(t?.tsRating, 1)}</td><td className="r num">{nf(t?.adjRating)}</td>
            <td className="r num">{rk ? record(rk.wins ?? 0, rk.losses ?? 0, rk.ties ?? 0) : s ? record(s.w, s.l, s.t) : '\u2014'}</td>
            <td className="r num">{nf(x?.opr)}</td><td className="r num">{nf(x?.dpr)}</td><td className="r num">{nf(x?.ccwm)}</td></tr>; })}
      </tbody></table></div> : <EmptyState>No teams listed for this event yet.</EmptyState>)}

      {active === 'solo' && (soloSorted.length ? <div className="tbl-wrap"><table className="tbl"><thead><tr><th className="r">#</th><th>Team</th><th className="r">Combined</th><th className="r">Coding</th><th className="r">Driving</th></tr></thead><tbody>
        {soloSorted.map((s, i) => { const t = T(s.team); return <tr key={s.team}><td className="r num muted">{i + 1}</td><td>{t ? <TeamCell t={t} /> : <TeamLink code={s.team}>{s.team}</TeamLink>}</td><td className="r num"><b>{s.total ?? '\u2014'}</b></td><td className="r num">{s.programming ?? '\u2014'}</td><td className="r num">{s.driver ?? '\u2014'}</td></tr>; })}
      </tbody></table></div> : <EmptyState>No solo results for this event yet.</EmptyState>)}

      {/* Print sheet: hidden on screen, the only thing shown when printing. */}
      <div className="print-only">
        <h2>{d.name}</h2><p>{fmtRange(d.start, d.end)}</p>
        <table><thead><tr><th>Team</th><th>Name</th><th>{VALUE_LABEL}</th><th>TrueSkill</th><th>OPR</th><th>DPR</th><th>Solo</th><th>Notes</th></tr></thead><tbody>
          {sorted.map((c) => { const t = T(c); return <tr key={c}><td>{c}</td><td>{t?.name ?? reg.get(c)?.name}</td><td>{t?.value ?? ''}</td><td>{nf(t?.tsRating, 1)}</td><td>{nf(t?.oprAvg)}</td><td>{nf(t?.dprAvg)}</td><td>{t?.score ?? ''}</td><td className="notes">&nbsp;</td></tr>; })}
        </tbody></table><p style={{ fontSize: '9pt' }}>{COPY.disclaimer}</p>
      </div>
    </>
  );
}
