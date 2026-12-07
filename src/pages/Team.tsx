import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { RECENT_MAX, SIMILAR_COUNT, SITE_NAME, VALUE_LABEL, VALUE_PARTS } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { DotStrip, LineChart, type Series } from '../components/charts';
import { Accordion, EmptyState, ErrorState, Icon, InfoTip, Skeleton, Tabs, Tip } from '../components/ui';
import { GradeChip, PartBar, RankText, StarButton, TeamCell, TeamLink, ValueBadge } from '../components/team';
import { confidenceLevel, normCode, peersOf, rankLine, similarTeams, strengths, tierFor, topPercent, type Core } from '../data/derive';
import { useData, useResource } from '../data/DataContext';
import { loadTeamDetail } from '../data/load';
import type { Team, TeamDetail } from '../data/types';
import { nf, pct, record } from '../lib/format';
import { useIsMobile, useTitle } from '../lib/hooks';
import { notesStore, pushRecent } from '../lib/store';
import { EloChart, MatchHistory, SimilarList, UpcomingCard, playOrder } from '../components/TeamHistory';
import { useUpcomingEvents } from '../data/upcoming';
import { avgQualificationPercent, useTeamEventFiles } from '../data/teamEvents';
import type { EventDetail } from '../data/types';
import type { UpcomingEvent } from '../data/types';

type Tab = 'overview' | 'matches' | 'history' | 'solo';
const dash = '\u2014';

function Hero({ core, t }: { core: Core; t: Team }) {
  const s = core.soloByCode.get(normCode(t.team));
  const top = topPercent(core, t, 'value');
  const solo = s ? { overall: s.rank, of: core.solo.length } : null;
  return (
    <div className="hero">
      <div className="card"><span className="lbl">{VALUE_LABEL} <InfoTip text={COPY.valueTip} /></span>
        <ValueBadge value={t.value} size="l" tip={false} />
        <span className="rankline">{tierFor(t.value)}{top ? ` \u00B7 Top ${top}% of teams` : ''}</span>
        <RankText label={VALUE_LABEL} r={rankLine(core, t, 'value')} t={t} /></div>
      <div className="card"><span className="lbl">TrueSkill <InfoTip text={COPY.tsTip} /></span>
        <span className="big-n num">{nf(t.tsRating, 1)}</span><RankText label="TrueSkill" r={rankLine(core, t, 'ts')} t={t} /></div>
      <div className="card"><span className="lbl">Elo <InfoTip text={COPY.eloTip} /></span>
        <span className="big-n num">{nf(t.adjRating)}</span><span className="rankline">Raw Elo {nf(t.rating)}</span><RankText label="Elo" r={rankLine(core, t, 'elo')} t={t} /></div>
      <div className="card"><span className="lbl">Solo combined</span>
        {s ? <><span className="big-n num">{s.score}</span><span className="rankline">{s.coding} coding, {s.driving} driving</span><span className="rankline">Solo rank #{solo!.overall} of {solo!.of}</span></>
          : <span className="muted">{COPY.emptySolo}</span>}</div>
    </div>
  );
}

function RecordCard({ t, files }: { t: Team; files: Map<string, EventDetail> | null }) {
  const q = avgQualificationPercent(t, files);
  const cells: [string, string, string?][] = [
    ['W-L-T', record(t.wins, t.losses, t.ties)], ['Win%', pct(t.winPct), COPY.winTip], ['Events', String(t.events)], ['Matches', String(t.matches)],
    ['OPR', nf(t.oprAvg), COPY.oprTip], ['DPR (lower is better)', nf(t.dprAvg), COPY.dprTip], ['CCWM', nf(t.ccwmAvg), COPY.ccwmTip],
    ['Avg qualification rank', q ? `Top ${q.percent}%` : dash, COPY.qualTip],
  ];
  return (
    <div className="card">
      <h3 style={{ marginBottom: 10 }}>Record and advanced stats</h3>
      <div className="statgrid">{cells.map(([l, v, tip]) => <div key={l}><div className="l">{tip ? <Tip text={tip}>{l}</Tip> : l}</div><div className="v num">{v}</div></div>)}</div>
    </div>
  );
}

function Notes({ code }: { code: string }) {
  const notes = notesStore.useValue();
  return (
    <div className="card">
      <h3 style={{ marginBottom: 8 }}>Notes</h3>
      <textarea className="input" aria-label={`Notes for ${code}`} value={notes[code] ?? ''} onChange={(e) => notesStore.set((n) => ({ ...n, [code]: e.target.value }))} placeholder="Add a note about this team" />
      <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{COPY.notesHelper}</p>
    </div>
  );
}

function Overview({ core, t, detail, upcoming, upcomingLoading, files }: { core: Core; t: Team; detail: TeamDetail | null; upcoming: UpcomingEvent[]; upcomingLoading: boolean; files: Map<string, EventDetail> | null }) {
  const mobile = useIsMobile();
  const peers = useMemo(() => peersOf(core, t), [core, t]);
  const recent = useMemo(() => (detail ? [...detail.matches].filter((m) => m.scored).sort(playOrder(detail)).reverse().map((m) => ({ win: m.result === 'W' || /^win/i.test(m.result) || (m.scoreFor != null && m.scoreAgainst != null && m.scoreFor > m.scoreAgainst), eloDelta: m.eloDelta })) : undefined), [detail]);
  const chips = strengths(core, t, recent);
  const sim = useMemo(() => similarTeams(core, t, SIMILAR_COUNT), [core, t]);
  const simRegion = useMemo(() => similarTeams(core, t, SIMILAR_COUNT, t.region), [core, t]);
  return (
    <>
      <UpcomingCard events={upcoming} detail={detail} team={t} loading={upcomingLoading} files={files} />
      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ marginBottom: 10 }}>{VALUE_LABEL} breakdown</h3>
        <div className="stack" style={{ gap: 8 }}>{VALUE_PARTS.map((p) => <PartBar key={p.key} label={p.label} weight={p.weight} v={t[p.key]} />)}</div>
        {t.valueSolo == null && <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>{COPY.noSoloNote}</p>}
      </div>
      {chips.length > 0 && <div className="strengths" style={{ marginBottom: 14 }}>{chips.map((c) => <Tip key={c.label} text={c.pct != null ? `Top ${c.pct}% (${c.hint})` : c.hint}><span className="chip on">{c.label}</span></Tip>)}</div>}
      <div className="two-col" style={{ marginBottom: 14 }}>
        <RecordCard t={t} files={files} />
        <div className="card">
          <h3 style={{ marginBottom: 6 }}>Where they sit</h3>
          <p className="muted" style={{ fontSize: 12.5 }}>Compared with {nf(peers.length)} ranked teams in {t.region}{t.grade ? `, ${t.grade}` : ''}.</p>
          {FEATURES.charts && (['opr', 'dpr', 'ccwm'] as const).map((k) => {
            const get = (x: Team) => (k === 'opr' ? x.oprAvg : k === 'dpr' ? x.dprAvg : x.ccwmAvg);
            const vals = peers.map(get).filter((v): v is number => v != null);
            return <div className="dotstrip" key={k}><span><b>{k.toUpperCase()}</b></span><DotStrip values={vals} mine={get(t)} label={k.toUpperCase()} /></div>;
          })}
        </div>
      </div>
      {detail && <div style={{ marginBottom: 14 }}><EloChart detail={detail} /></div>}
      {FEATURES.notes && <div style={{ marginBottom: 14 }}><Notes code={t.team} /></div>}
      <Accordion title="Extra stats" defaultOpen={!mobile}>
        <div className="kv"><span>Raw Elo</span><span>{nf(t.rating)}</span><span>CCWM rank</span><span>{t.ccwmRank ?? dash}</span>{t.lastMatchAt && <><span>Last match</span><span>{new Date(t.lastMatchAt).toLocaleDateString()}</span></>}{t.organization && <><span>Organization</span><span>{t.organization}</span></>}</div>
        <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Confidence: <b style={{ color: 'var(--text)' }}>{confidenceLevel(t)}</b>. {t.provisional ? COPY.provTip : ''}</p>
      </Accordion>
      <Accordion title="Similar teams" defaultOpen={!mobile}>
        <p className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>{COPY.similarNote}</p>
        <SimilarList items={sim} empty="No similar teams found." />
      </Accordion>
      <Accordion title={`Similar teams in ${t.region}`}>
        <SimilarList items={simRegion} empty={`No similar teams found in ${t.region}.`} />
      </Accordion>
    </>
  );
}

function SoloTab({ core, t, detail }: { core: Core; t: Team; detail: TeamDetail | null }) {
  const s = core.soloByCode.get(normCode(t.team));
  if (!s) return <EmptyState>{COPY.emptySolo}</EmptyState>;
  const rows = [['Best', s.event, s.coding, s.driving], ['2nd best', s.event2, s.coding2, s.driving2], ['3rd best', s.event3, s.coding3, s.driving3]] as const;
  return (
    <div className="stack">
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Result</th><th>Event</th><th className="r">Coding</th><th className="r">Driving</th><th className="r">Combined</th></tr></thead><tbody>
        {rows.map(([l, ev, c, d]) => c == null && d == null ? <tr key={l}><td>{l}</td><td colSpan={4} className="muted">{l === '2nd best' ? COPY.soloNoSecond : l === '3rd best' ? COPY.soloNoThird : ''}</td></tr>
          : <tr key={l}><td>{l}</td><td className={ev ? '' : 'muted'}>{ev ?? COPY.soloNameMissing}</td><td className="r num">{c}</td><td className="r num">{d}</td><td className="r num">{(c ?? 0) + (d ?? 0)}</td></tr>)}
      </tbody></table></div>
      {detail && detail.events.some((e) => e.driver != null || e.programming != null) && (
        <Accordion title="Solo scores by event" defaultOpen>
          <table className="subtbl"><thead><tr><th>Event</th><th>Coding</th><th>Driving</th></tr></thead><tbody>{detail.events.filter((e) => e.driver != null || e.programming != null).map((e) => <tr key={e.eventId}><td>{e.name}</td><td>{e.programming ?? dash}</td><td>{e.driver ?? dash}</td></tr>)}</tbody></table>
        </Accordion>
      )}
    </div>
  );
}

function History({ detail }: { detail: TeamDetail }) {
  const [metric, setMetric] = useState<'elo' | 'ts' | 'value'>('elo');
  const h = detail.history;
  const has = { elo: h.some((x) => x.adjRating != null), ts: h.some((x) => x.tsRating != null || x.tsMu != null), value: h.some((x) => x.value != null) };
  const opts = ([['elo', 'Elo (adjusted)'], ['ts', 'TrueSkill'], ['value', VALUE_LABEL]] as const).filter(([k]) => has[k]);
  const get = (x: typeof h[number]) => (metric === 'value' ? x.value : metric === 'ts' ? (x.tsRating ?? (x.tsMu != null && x.tsSigma != null ? x.tsMu - 3 * x.tsSigma : null)) : x.adjRating);
  const series: Series[] = [{ key: metric, label: '', color: 'var(--accent)', pts: h.map((x, i) => ({ x: i, y: get(x) })).filter((p): p is { x: number; y: number } => p.y != null) }];
  const names = new Map(detail.events.map((e) => [e.eventId, e.name]));
  return (
    <div className="stack">
      <EloChart detail={detail} />
      {h.length > 1 && opts.length > 1 && <div className="card">
        <div className="row wrap" style={{ marginBottom: 8 }}><h3>Rating after each event</h3><span className="spacer" />
          <div className="seg" role="group" aria-label="Metric">{opts.map(([k, l]) => <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>{l}</button>)}</div></div>
        <LineChart series={series} xLabels={h.map((x) => names.get(x.eventId) ?? x.eventId)} yLabel="Rating after each event" />
      </div>}
      {detail.events.length > 0 && <Accordion title="Events attended" defaultOpen>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Date</th><th>Event</th><th className="r">W-L-T</th><th className="r">OPR</th><th className="r">DPR</th><th className="r">CCWM</th></tr></thead><tbody>
          {detail.events.map((e) => <tr key={e.eventId}><td className="muted">{e.start?.slice(0, 10) ?? dash}</td>
            <td>{FEATURES.events ? <Link to={`/event/${e.eventId}`} className="teamlink">{e.name}</Link> : e.name}</td>
            <td className="r num">{record(e.wins, e.losses, e.ties)}</td><td className="r num">{nf(e.opr)}</td><td className="r num">{nf(e.dpr)}</td><td className="r num">{nf(e.ccwm)}</td></tr>)}
        </tbody></table></div>
      </Accordion>}
    </div>
  );
}

export function TeamPage() {
  const { code = '' } = useParams();
  const { status, core, error, retry, meta } = useData();
  const version = meta?.version ?? '';
  const loc = useLocation();
  const nav = useNavigate();
  const t = core?.byCode.get(normCode(decodeURIComponent(code))) ?? null;
  const [tab, setTab] = useState<Tab>('overview');
  const detail = useResource(t ? () => loadTeamDetail(t.team) : null, [t?.team, version]);
  const upcoming = useUpcomingEvents(t, detail.data, detail.loading);
  const files = useTeamEventFiles(detail.data, version);
  
useTitle(
  t
    ? `${t.team} ${t.name} | RECF Team Profile | ${SITE_NAME}`
    : `Team Profile | ${SITE_NAME}`,
  t
    ? `Explore RECF robotics team ${t.team}${t.name ? `, ${t.name}` : ''} from ${t.region}${t.grade ? ` (${t.grade})` : ''}. View team ratings, Elo, TrueSkill, competition record, ${t.events} events, ${t.matches} matches, and Solo Challenge performance on RECF Scouting.`
    : 'Explore RECF robotics team profiles, competition ratings, Elo rankings, match history, and Solo Challenge performance.'
);

  useEffect(() => { if (t) pushRecent(t.team, RECENT_MAX); }, [t]);
  useEffect(() => setTab('overview'), [code]);

  if (status === 'loading') return <Skeleton h={60} n={6} />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;
  const from = (loc.state as { from?: string; label?: string | null } | null) ?? null;
  const back = (
    <Link to={from?.from ?? '/teams'} className="back"><Icon name="chevL" size={16} />Back to {from?.label ?? 'Teams'}</Link>
  );
  if (!t) return <>{back}<EmptyState title={COPY.notFoundTeam}><Link className="btn" to="/teams">Search teams</Link></EmptyState></>;

  const d = detail.data;
  const tabs = [{ key: 'overview' as Tab, label: 'Overview' }, { key: 'matches' as Tab, label: 'Matches' }, ...(d && (d.history.length || d.events.length) ? [{ key: 'history' as Tab, label: 'History' }] : []), { key: 'solo' as Tab, label: 'Solo' }];
  const summary = `${t.team} ${t.name} (${t.region}${t.grade ? ', ' + t.grade : ''}) - ${VALUE_LABEL} ${t.value ?? dash}, TrueSkill ${nf(t.tsRating, 1)}, Elo ${nf(t.adjRating)}, record ${record(t.wins, t.losses, t.ties)}, OPR ${nf(t.oprAvg)}, DPR ${nf(t.dprAvg)}, CCWM ${nf(t.ccwmAvg)}${t.score != null ? `, solo ${t.score} (${t.coding} coding, ${t.driving} driving)` : ''}.`;
  const copy = (txt: string) => navigator.clipboard?.writeText(txt).catch(() => {});

  return (
    <>
      {back}
      <div className="team-head">
        <div>
          <div className="row"><span className="big">{t.team}</span><StarButton code={t.team} /></div>
          <div className="row wrap"><h2 style={{ fontWeight: 500 }}>{t.name}</h2></div>
          <div className="row wrap muted"><span>{t.region}</span><GradeChip grade={t.grade} />{t.provisional && <Tip text={COPY.provTip}><span className="chip">Provisional</span></Tip>}</div>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => copy(location.href)}><Icon name="share" size={15} /> Share link</button>
          {FEATURES.compare && <button className="btn" onClick={() => nav(`/compare?teams=${t.team}`)}>Compare</button>}
          {FEATURES.predictor && <button className="btn" onClick={() => nav(`/predict?red=${t.team}`)}>Predict</button>}
          <button className="btn" onClick={() => copy(summary)}><Icon name="copy" size={15} /> Copy scouting summary</button>
        </div>
      </div>
      <Hero core={core} t={t} />
      {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={setTab} />}
      {tab === 'overview' && <Overview core={core} t={t} detail={d} upcoming={upcoming.events} upcomingLoading={upcoming.loading} files={files.data} />}
      {tab === 'matches' && (detail.loading && !d ? <Skeleton h={60} n={4} /> : <MatchHistory detail={d} team={t} files={files.data} />)}
      {tab === 'history' && d && <History detail={d} />}
      {tab === 'solo' && <SoloTab core={core} t={t} detail={d} />}
      {detail.error && <div className="muted" style={{ marginTop: 12 }}>Match history could not be loaded. <button className="btn sm" onClick={detail.retry}>Retry</button></div>}
    </>
  );
}

