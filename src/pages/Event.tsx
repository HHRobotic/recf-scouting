import { EventLevel } from '../components/EventLevel';
import { lookBackAlliances } from '../data/eventModel';
import { hasBestOfThreeFinal } from '../data/alliances';
import { PlacementCard } from '../components/Placement';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { Delta, Surrogate, TeamCell, TeamLink, ValueBadge } from '../components/team';
import { Bracket } from '../components/Bracket';
import { AlliancesTab } from '../components/Alliances';
import { PredictionLine, ProjectionLine, ProjectionMissing, ProjectionToggle, useProjectionsOn } from '../components/Projection';
import { callsByMatch, projectMatch, type Projection } from '../data/projection';
import { summarizeCalls, type MatchCall } from '../data/eventModel';
import { AccuracyCard } from '../components/Accuracy';
import { EmptyState, ErrorState, Icon, Skeleton, Tabs, Th } from '../components/ui';
import { gradeShort, normCode } from '../data/derive';
import { useData, useResource } from '../data/DataContext';
import { loadEvent } from '../data/load';
import type { EventDetail, EventMatch } from '../data/types';
import { fmtMatchTime, fmtRange, nf, record } from '../lib/format';
import { useIsMobile, useTitle } from '../lib/hooks';
import { watchStore } from '../lib/store';
import { statusChip } from './Events';
import { computeStandings } from '../data/standings';

const ROUND_NAME: Record<number, string> = { 2: 'Qualification', 6: 'Round of 16', 3: 'Quarterfinals', 4: 'Semifinals', 5: 'Finals' };
const ROUND_ORDER = [2, 6, 3, 4, 5];
type TabKey = 'standings' | 'matches' | 'playoffs' | 'alliances' | 'teams' | 'forecast' | 'solo';

function MatchCard({ m, watch, proj, showMissing, call }: { m: EventMatch; watch: string[]; proj?: Projection | null; showMissing?: boolean; call?: MatchCall }) {
  const win = m.scored && m.red.score != null && m.blue.score != null && m.red.score !== m.blue.score ? (m.red.score > m.blue.score ? 'red' : 'blue') : null;
  const al = (side: 'red' | 'blue') => {
    const s = m[side];
    return (
      <div className={`alliance ${side} ${win === side ? 'win' : ''}`}>
        <span className="side"><span>{side === 'red' ? 'Red' : 'Blue'}{win === side ? ' (winner)' : ''}</span><b className="num">{m.scored ? s.score ?? '\u2014' : '\u2014'}</b></span>
        {s.teams.map((t) => <span key={t.code} className={`tm ${watch.includes(t.code) ? 'watched' : ''}`}><TeamLink code={t.code}>{t.code}</TeamLink>{t.sitting && <Surrogate />}<Delta v={t.eloDelta} /></span>)}
      </div>
    );
  };
  return (
    <div className="mcard">
      <div className="mn"><b>{m.name || `Match ${m.matchnum}`}</b><span title={m.timeEstimated ? 'Estimated time' : undefined}>{fmtMatchTime(m.scheduled, m.timeEstimated, false)}</span>{!m.scored && <span className="chip">Scheduled</span>}</div>
      {al('red')}{al('blue')}
      {call ? <PredictionLine call={call} /> : proj ? <ProjectionLine p={proj} /> : showMissing ? <ProjectionMissing /> : null}
    </div>
  );
}

export function EventPage() {
  const { id = '' } = useParams();
  const { status, core, error, retry, meta } = useData();
  const res = useResource(() => loadEvent(id), [id, meta?.version]);
  const [tab, setTab] = useState<TabKey | null>(null);
  const [round, setRound] = useState('');
  const [division, setDivision] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [tq, setTq] = useState('');
  const [teamSort, setTeamSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'team', dir: 'asc' });
  const watch = watchStore.useValue();
  const mobile = useIsMobile();
  const projectionsOn = useProjectionsOn();
  const d = res.data;
  
useTitle(
  d
    ? `${d.name} | RECF Achieve Event | ${SITE_NAME}`
    : `Event | ${SITE_NAME}`,
  d
    ? `${d.name}, an RECF Achieve event${d.city ? ` in ${d.city}` : ''}${d.region ? `, ${d.region}` : ''}. Teams, standings, match results, and solo scores.`
    : 'Explore RECF robotics competitions, participating teams, event standings, match results, and competition statistics.'
);

  useEffect(() => { setTab(null); setDivision(''); setRound(''); }, [id]);
  const standings = useMemo(() => (d ? computeStandings(d) : []), [d]);
  const calls = useMemo(() => (d ? callsByMatch(d) : new Map<string, MatchCall>()), [d]);
  const accuracy = useMemo(() => summarizeCalls([...calls.values()]), [calls]);
  const teamCodes = useMemo(() => {
    const s = new Set<string>();
    d?.registered.forEach((t) => s.add(t.code));
    d?.matchList.forEach((m) => [...m.red.teams, ...m.blue.teams].forEach((t) => s.add(t.code)));
    d?.teamStats.forEach((t) => s.add(t.team));
    return [...s].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [d]);

  if (status === 'error') return <ErrorState onRetry={retry} detail={error} />;
  if ((res.loading && !res.data) || status === 'loading') return <Skeleton h={40} n={6} />;
  if (res.error) return <ErrorState onRetry={res.retry} />;
  const back = <Link to="/events" className="back"><Icon name="chevL" size={16} />Back to Events</Link>;
  if (!d || !core) return <>{back}<EmptyState>{COPY.notFoundEvent}</EmptyState></>;

  const T = (c: string) => core.byCode.get(normCode(c));
  const reg = new Map(d.registered.map((t) => [t.code, t]));
  const multiDiv = d.divisions.length > 1;
  const shownStandings = standings.filter((r) => !division || r.division === division);
  const showElo = standings.some((r) => r.elo != null);
  const officialRanks = standings.some((r) => r.official);
  const hasBracket = d.matchList.some((m) => [3, 4, 5, 6].includes(m.round));
  const hasStandings = standings.length > 0;
  const hasMatches = d.matchList.some((m) => m.round !== 1);
  const rounds = ROUND_ORDER.filter((r) => d.matchList.some((m) => m.round === r));
  const matches = d.matchList.filter((m) => m.round !== 1 && (!round || String(m.round) === round) && (!division || m.division === division) &&
    (!mineOnly || [...m.red.teams, ...m.blue.teams].some((t) => watch.includes(t.code))) &&
    (!tq || [...m.red.teams, ...m.blue.teams].some((t) => t.code.toLowerCase().startsWith(tq.toLowerCase()))))
    .sort((a, b) => ROUND_ORDER.indexOf(a.round) - ROUND_ORDER.indexOf(b.round) || a.instance - b.instance || a.matchnum - b.matchnum);
  const statMap = new Map(d.teamStats.map((s) => [s.team, s]));
  const soloSorted = [...d.solo].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
  const tabs: { key: TabKey; label: string }[] = [
    ...(hasStandings ? [{ key: 'standings' as const, label: 'Standings' }] : []), ...(hasMatches ? [{ key: 'matches' as const, label: 'Matches' }] : []),
    ...(hasBracket ? [{ key: 'playoffs' as const, label: 'Playoffs' }, { key: 'alliances' as const, label: 'Alliances' }] : []), { key: 'teams' as const, label: d.ui === 'upcoming' ? 'Registered teams' : 'Teams' },
    ...(d.registered.length >= 4 && !d.matchList.some((m) => m.scored) ? [{ key: 'forecast' as const, label: 'Qual forecast' }] : []),
    ...(d.solo.length ? [{ key: 'solo' as const, label: 'Solo' }] : []),
  ];
  const active: TabKey = tab && tabs.some((t) => t.key === tab) ? tab : tabs[0].key;
  const divisionSelect = multiDiv && (
    <select className="select" aria-label="Division" value={division} onChange={(e) => setDivision(e.target.value)}>
      <option value="">All divisions</option>{d.divisions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const sortGet: Record<string, (c: string) => number | string | null> = {
    team: (c) => c, region: (c) => reg.get(c)?.region ?? T(c)?.region ?? null, value: (c) => T(c)?.value ?? null, ts: (c) => T(c)?.tsRating ?? null, elo: (c) => T(c)?.adjRating ?? null,
    opr: (c) => statMap.get(c)?.opr ?? null, dpr: (c) => statMap.get(c)?.dpr ?? null, ccwm: (c) => statMap.get(c)?.ccwm ?? null,
  };
  const teamsSorted = [...teamCodes].sort((a, b) => {
    const x = sortGet[teamSort.key](a), y = sortGet[teamSort.key](b), m = teamSort.dir === 'asc' ? 1 : -1;
    if (x == null && y == null) return a.localeCompare(b, undefined, { numeric: true });
    if (x == null) return 1; // blanks sink whichever way it is sorted
    if (y == null) return -1;
    const c = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) : (x as number) - (y as number);
    return m * c || a.localeCompare(b, undefined, { numeric: true }); // team number order is the tiebreak
  });
  const sortBy = (key: string, first: 'asc' | 'desc') => setTeamSort((p) => (p.key === key ? { key, dir: p.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: first }));
  const SortTh = ({ k, label, first = 'desc', right = true }: { k: string; label: string; first?: 'asc' | 'desc'; right?: boolean }) => (
    <Th right={right} sort={{ active: teamSort.key === k, dir: teamSort.dir, onClick: () => sortBy(k, first) }}>{label}</Th>
  );

  return (
    <>
      {back}
      <div className="page-head"><div><div className="row wrap"><h1>{d.name}</h1>{statusChip(d)}</div>
        <p>{[fmtRange(d.start, d.end), [d.city, d.country].filter(Boolean).join(', '), d.region, d.teams ? `${d.teams} teams` : null].filter(Boolean).join(' \u00B7 ')}</p>
        <p>Competition level: <EventLevel id={d.id} /></p></div>
        {FEATURES.printSheet && teamCodes.length > 0 && <button className="btn no-print" onClick={() => window.print()} title={COPY.printHint}><Icon name="print" size={15} /> Print scouting sheet</button>}</div>
      <Tabs tabs={tabs} value={active} onChange={setTab} />

      {active === 'standings' && (
        <>
          {divisionSelect && <div className="filters">{divisionSelect}</div>}
          {mobile ? (
            <><div className="tcards">{shownStandings.map((r) => { const t = T(r.team), x = statMap.get(r.team); return (
              <div key={`${r.division}-${r.team}`} className={`tcard ${watch.includes(r.team) ? 'watch-card' : ''}`}>
                <div className="tcard-top"><span className="muted num" style={{ width: 26 }}>{r.rank}</span><div style={{ flex: 1, minWidth: 0 }}>{t ? <TeamCell t={t} /> : <TeamLink code={r.team}>{r.team}</TeamLink>}</div><ValueBadge value={t?.value ?? null} /></div>
                <div className="tcard-stats"><span>W-L-T <b>{record(r.w, r.l, r.t)}</b></span><span>WP <b>{r.wp.toFixed(2)}</b></span><span>SP <b>{r.sp.toFixed(1)}</b></span>{showElo && <span>Elo <Delta v={r.elo} /></span>}</div>
                <details><summary>CCWM, OPR, DPR</summary><div className="kv"><span>CCWM</span><span>{nf(x?.ccwm, 1)}</span><span>OPR</span><span>{nf(x?.opr, 1)}</span><span>DPR</span><span>{nf(x?.dpr, 1)}</span><span>TrueSkill</span><span>{nf(t?.tsRating, 1)}</span></div></details>
              </div>); })}</div><p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>{officialRanks ? COPY.standingsNoteOfficial : COPY.standingsNote}</p></>
          ) : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr>
            <Th right info={officialRanks ? COPY.rankOfficialTip : undefined}>Rank</Th>{multiDiv && !division && <Th>Division</Th>}<Th>Team</Th><Th right>W-L-T</Th>
            <Th right info={COPY.wpTip}>WP</Th><Th right info={COPY.spTip}>SP</Th>
            <Th right info={COPY.eventStatTip}>CCWM</Th><Th right>OPR</Th><Th right>DPR</Th>
            {showElo && <Th right info={COPY.eventEloTip}>Elo</Th>}
            <Th right>{VALUE_LABEL}</Th><Th right>TrueSkill</Th>
          </tr></thead><tbody>
            {shownStandings.map((r) => { const t = T(r.team), x = statMap.get(r.team); return (
              <tr key={`${r.division}-${r.team}`} className={watch.includes(r.team) ? 'watch-row' : undefined}>
                <td className="r num">{r.rank}</td>
                {multiDiv && !division && <td className="muted">{d.divisions.find((x2) => x2.id === r.division)?.name ?? r.division}</td>}
                <td>{t ? <TeamCell t={t} /> : <TeamLink code={r.team}>{r.team}</TeamLink>}</td>
                <td className="r num">{record(r.w, r.l, r.t)}</td><td className="r num">{r.wp.toFixed(2)}</td><td className="r num">{r.sp.toFixed(1)}</td>
                <td className="r num">{nf(x?.ccwm, 1)}</td><td className="r num">{nf(x?.opr, 1)}</td><td className="r num">{nf(x?.dpr, 1)}</td>
                {showElo && <td className="r"><Delta v={r.elo} /></td>}
                <td className="r"><ValueBadge value={t?.value ?? null} /></td><td className="r num">{nf(t?.tsRating, 1)}</td></tr>); })}
          </tbody></table><p className="muted" style={{ fontSize: 12.5, padding: 10 }}>{officialRanks ? COPY.standingsNoteOfficial : COPY.standingsNote}</p></div>
          )}
        </>
      )}

      {active === 'matches' && (<>
        <AccuracyCard a={accuracy} />
        <div className="filters">
          {divisionSelect}
          <select className="select" aria-label="Round" value={round} onChange={(e) => setRound(e.target.value)}><option value="">All rounds</option>{rounds.map((r) => <option key={r} value={r}>{ROUND_NAME[r]}</option>)}</select>
          <input className="input" placeholder="Team number" aria-label="Filter by team" value={tq} onChange={(e) => setTq(e.target.value)} />
          {(matches.some((m) => !m.scored) || calls.size > 0) && <ProjectionToggle />}
          {FEATURES.watchlist && <label className="check"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> My watchlist</label>}
        </div>
        {matches.length ? <div className="mcards">{matches.map((m) => <MatchCard key={m.id} m={m} watch={watch} proj={projectionsOn && !m.scored ? projectMatch(core, m.red.teams.map((t) => t.code), m.blue.teams.map((t) => t.code), d) : null} showMissing={projectionsOn && !m.scored} call={projectionsOn && m.scored ? calls.get(m.id) : undefined} />)}</div> : <EmptyState>{COPY.emptyMatchesEvent}</EmptyState>}
      </>)}

      {active === 'playoffs' && <><p className="muted" style={{ fontSize: 13 }}>~ marks each alliance’s projected finish, estimated before the playoffs began.{multiDiv && !division ? ' Choose a division to see them.' : ''}</p>
        <Bracket matches={d.matchList.filter((m) => !division || m.division === division)} projected={multiDiv && !division ? undefined : new Map(lookBackAlliances({ ...d, matchList: d.matchList.filter((m) => !division || m.division === division) }, hasBestOfThreeFinal(d))?.rows.map((r) => [r.seed, r.projected]))} /></>}
      {active === 'alliances' && <AlliancesTab event={d} core={core} />}

      {active === 'teams' && (teamCodes.length && mobile ? (
        <>
          <div className="filters">
            <label className="muted" htmlFor="tsort">Sort by</label>
            <select id="tsort" className="select" value={teamSort.key} onChange={(e) => setTeamSort({ key: e.target.value, dir: e.target.value === 'team' || e.target.value === 'region' || e.target.value === 'dpr' ? 'asc' : 'desc' })}>
              {[['team', 'Team number'], ['region', 'Region'], ['value', VALUE_LABEL], ['ts', 'TrueSkill'], ['elo', 'Elo'], ['opr', 'OPR'], ['dpr', 'DPR'], ['ccwm', 'CCWM']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button className="btn" onClick={() => setTeamSort((p) => ({ ...p, dir: p.dir === 'asc' ? 'desc' : 'asc' }))}>{teamSort.dir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </div>
          <div className="tcards">{teamsSorted.map((c) => { const t = T(c), r = reg.get(c), x = statMap.get(c); return (
            <div key={c} className="tcard">
              <div className="tcard-top"><div style={{ flex: 1, minWidth: 0 }}>{t ? <TeamCell t={t} star /> : <span className="teamcell"><span className="code">{c}</span><span className="nm">{r?.name}</span></span>}</div>{(r?.grade ?? t?.grade) && <span className="gchip">{gradeShort(r?.grade ?? t?.grade ?? null)}</span>}<ValueBadge value={t?.value ?? null} /></div>
              <div className="muted" style={{ marginTop: 4 }}>{r?.region ?? t?.region ?? '\u2014'}</div>
              <div className="tcard-stats"><span>TrueSkill <b>{nf(t?.tsRating, 1)}</b></span><span>Elo <b>{nf(t?.adjRating)}</b></span></div>
              <details><summary>At this event</summary><div className="kv"><span>OPR</span><span>{nf(x?.opr)}</span><span>DPR</span><span>{nf(x?.dpr)}</span><span>CCWM</span><span>{nf(x?.ccwm)}</span></div></details>
            </div>); })}</div>
        </>
      ) : teamCodes.length ? <div className="tbl-wrap"><table className="tbl"><thead><tr>
        <SortTh k="team" label="Team" first="asc" right={false} /><SortTh k="region" label="Region" first="asc" right={false} />
        <SortTh k="value" label={VALUE_LABEL} /><SortTh k="ts" label="TrueSkill" /><SortTh k="elo" label="Elo" />
        <SortTh k="opr" label="OPR" /><SortTh k="dpr" label="DPR" first="asc" /><SortTh k="ccwm" label="CCWM" />
      </tr></thead><tbody>
        {teamsSorted.map((c) => { const t = T(c), r = reg.get(c), x = statMap.get(c);
          return <tr key={c} className={watch.includes(c) ? 'watch-row' : undefined}><td>{t ? <TeamCell t={t} star /> : <span className="teamcell"><span className="code">{c}</span><span className="nm">{r?.name}</span></span>}</td>
            <td className="muted">{r?.region ?? t?.region ?? '\u2014'} {(r?.grade ?? t?.grade) && <span className="gchip">{gradeShort(r?.grade ?? t?.grade ?? null)}</span>}</td>
            <td className="r"><ValueBadge value={t?.value ?? null} /></td><td className="r num">{nf(t?.tsRating, 1)}</td><td className="r num">{nf(t?.adjRating)}</td>
            <td className="r num">{nf(x?.opr)}</td><td className="r num">{nf(x?.dpr)}</td><td className="r num">{nf(x?.ccwm)}</td></tr>; })}
      </tbody></table></div> : <EmptyState>No teams listed for this event yet.</EmptyState>)}

      {active === 'forecast' && <PlacementCard teams={d.registered.flatMap((t) => core.byCode.get(normCode(t.code)) ?? [])} />}

      {active === 'solo' && (soloSorted.length ? <div className="tbl-wrap"><table className="tbl"><thead><tr><th className="r">#</th><th>Team</th><th className="r">Combined</th><th className="r">Coding</th><th className="r">Driving</th></tr></thead><tbody>
        {soloSorted.map((s, i) => { const t = T(s.team); return <tr key={s.team}><td className="r num muted">{i + 1}</td><td>{t ? <TeamCell t={t} /> : <TeamLink code={s.team}>{s.team}</TeamLink>}</td><td className="r num"><b>{s.total ?? '\u2014'}</b></td><td className="r num">{s.programming ?? '\u2014'}</td><td className="r num">{s.driver ?? '\u2014'}</td></tr>; })}
      </tbody></table></div> : <EmptyState>No solo results for this event yet.</EmptyState>)}

      {/* Print sheet: hidden on screen, the only thing shown when printing. */}
      <div className="print-only">
        <h2>{d.name}</h2><p>{fmtRange(d.start, d.end)}</p>
        <table><thead><tr><th>Team</th><th>Name</th><th>{VALUE_LABEL}</th><th>TrueSkill</th><th>OPR</th><th>DPR</th><th>Solo</th><th>Notes</th></tr></thead><tbody>
          {teamCodes.map((c) => { const t = T(c); return <tr key={c}><td>{c}</td><td>{t?.name ?? reg.get(c)?.name}</td><td>{t?.value ?? ''}</td><td>{nf(t?.tsRating, 1)}</td><td>{nf(t?.oprAvg)}</td><td>{nf(t?.dprAvg)}</td><td>{t?.score ?? ''}</td><td className="notes">&nbsp;</td></tr>; })}
        </tbody></table><p style={{ fontSize: '9pt' }}>{COPY.disclaimer}</p>
      </div>
    </>
  );
}
