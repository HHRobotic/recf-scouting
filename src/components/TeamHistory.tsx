import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURES } from '../config/features';
import { STALE_UNPLAYED_DAYS } from '../config/constants';
import { COPY } from '../config/copy';
import type { SimilarTeam } from '../data/derive';
import type { EventDetail, Team, TeamDetail, UpcomingEvent } from '../data/types';
import { alliancesOf, findEventMatch, matchDeltas } from '../data/teamEvents';
import { useData } from '../data/DataContext';
import { callsByMatch, projectMatch } from '../data/projection';
import { PredictionLine, ProjectionLine, ProjectionMissing, ProjectionToggle, useProjectionsOn } from './Projection';
import { fmtMatchTime, fmtRange } from '../lib/format';
import { fmtDateTime, nf } from '../lib/format';
import { LineChart } from './charts';
import { Delta, Surrogate, TeamCell, TeamLink, ValueBadge } from './team';
import { EmptyState } from './ui';

type Match = TeamDetail['matches'][number];
/** Order matches are played in. The round CODES are not in this order: the Round of 16 is 6 but comes before the quarterfinals (3). */
export const ROUND_RANK: Record<number, number> = { 1: 0, 2: 1, 6: 2, 3: 3, 4: 4, 5: 5 };
/**
 * Oldest first, from the competition's own structure: the event's start date, then round, bracket slot, and match number.
 * The estimated time only breaks a tie. That keeps the order right even if an estimated time is off.
 */
export function playOrder(detail: TeamDetail) {
  const start = new Map(detail.events.map((e) => [e.eventId, e.start ?? '']));
  return (a: Match, b: Match) =>
    (start.get(a.eventId) ?? '').localeCompare(start.get(b.eventId) ?? '') || a.eventId.localeCompare(b.eventId)
    || (ROUND_RANK[a.round ?? 0] ?? 9) - (ROUND_RANK[b.round ?? 0] ?? 9) || a.instance - b.instance || a.matchnum - b.matchnum
    || (a.scheduled ?? '').localeCompare(b.scheduled ?? '');
}
/** A scheduled match that never got played and is long past is stale schedule data, not something to show. */
function isStaleUnplayed(m: Match, detail: TeamDetail) {
  if (m.scored) return false;
  // Matches with no time at all are aged by their event's start date.
  const when = m.scheduled ?? detail.events.find((e) => e.eventId === m.eventId)?.start;
  return !!when && Date.now() - Date.parse(when) > STALE_UNPLAYED_DAYS * 86_400_000;
}
const shortDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

/** Elo over time. Uses the rating after every match when published, otherwise the rating after each event. */
export function EloChart({ detail }: { detail: TeamDetail }) {
  const perMatch = useMemo(() => [...detail.matches].filter((m) => m.eloAfter != null).sort(playOrder(detail)), [detail]);
  const perEvent = useMemo(() => detail.history.filter((h) => h.rating != null), [detail]);
  const useMatches = perMatch.length >= 2;
  const pts = useMatches ? perMatch.map((m, i) => ({ x: i, y: m.eloAfter! })) : perEvent.map((h, i) => ({ x: i, y: h.rating! }));
  if (pts.length < 2) return null;
  const labels = useMatches ? perMatch.map((m) => shortDate(m.scheduled)) : perEvent.map((h) => shortDate(h.at));
  const first = pts[0].y, last = pts[pts.length - 1].y;
  return (
    <div className="card">
      <div className="row wrap" style={{ marginBottom: 8 }}>
        <h3>Elo over time</h3><span className="spacer" />
        <span className="muted" style={{ fontSize: 13 }}>{nf(first)} to {nf(last)} <Delta v={last - first} /></span>
      </div>
      <LineChart series={[{ key: 'elo', label: 'Elo', color: 'var(--accent)', pts }]} xLabels={labels} yLabel="Elo over time" />
      <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Raw Elo rating, oldest first. {useMatches ? 'One point per match.' : 'One point per event; match by match changes appear once they are published.'} The Elo shown elsewhere is adjusted: it pulls teams with few matches toward their starting rating.</p>
    </div>
  );
}

const RESULT: Record<string, string> = { W: 'Win', L: 'Loss', T: 'Tie' };
const resultOf = (m: Match) => {
  if (!m.scored) return '';
  const r = RESULT[m.result?.[0]?.toUpperCase() ?? ''] ?? (m.scoreFor != null && m.scoreAgainst != null ? (m.scoreFor > m.scoreAgainst ? 'Win' : m.scoreFor < m.scoreAgainst ? 'Loss' : 'Tie') : '');
  return /^win/i.test(m.result) ? 'Win' : /^loss|^lose/i.test(m.result) ? 'Loss' : /^tie/i.test(m.result) ? 'Tie' : r;
};
const ROUND_NAME: Record<number, string> = { 2: 'Qualification', 6: 'Round of 16', 3: 'Quarterfinal', 4: 'Semifinal', 5: 'Final' };

function Alliance({ label, codes, deltas, self }: { label: string; codes: string[]; deltas: Record<string, number>; self?: string }) {
  return (
    <div className="ally"><span className="muted">{label}</span>
      <span className="ally-teams">{codes.map((c) => <span key={c} className="mono">{c === self ? <b>{c}</b> : <TeamLink code={c}>{c}</TeamLink>}<Delta v={deltas[c]} /></span>)}</span>
    </div>
  );
}

/** Every match this team has played, newest first, with the Elo it won or lost. */
export function MatchHistory({ detail, team, files }: { detail: TeamDetail | null; team: Team; files: Map<string, EventDetail> | null }) {
  const [ev, setEv] = useState('');
  const [round, setRound] = useState('');
  const list = useMemo(() => (detail ? [...detail.matches].filter((m) => !isStaleUnplayed(m, detail)).sort(playOrder(detail)).reverse() : []), [detail]);
  if (!detail || !detail.matches.length) {
    return <EmptyState title={COPY.emptyMatches}>{!detail && <span style={{ maxWidth: 440 }}>{COPY.matchHistoryMissing}</span>}</EmptyState>;
  }
  const rounds = [...new Set(detail.matches.map((m) => m.round).filter((r): r is number => r != null))];
  const shown = list.filter((m) => (!ev || m.eventId === ev) && (!round || String(m.round) === round));
  const playedAll = shown.filter((m) => m.scored);
  const upcoming = shown.filter((m) => !m.scored).sort(playOrder(detail));
  const played = playedAll;
  const w = shown.filter((m) => resultOf(m) === 'Win').length, l = shown.filter((m) => resultOf(m) === 'Loss').length, t = shown.filter((m) => resultOf(m) === 'Tie').length;
  const net = shown.some((m) => m.eloDelta != null) ? shown.reduce((a, m) => a + (m.eloDelta ?? 0), 0) : null;
  return (
    <div className="stack">
      <div className="filters">
        <select className="select" aria-label="Filter by event" value={ev} onChange={(e) => setEv(e.target.value)}><option value="">All events</option>{detail.events.map((e) => <option key={e.eventId} value={e.eventId}>{e.name}</option>)}</select>
        {rounds.length > 0 && <select className="select" aria-label="Filter by round" value={round} onChange={(e) => setRound(e.target.value)}><option value="">All rounds</option>{rounds.map((r) => <option key={r} value={r}>{ROUND_NAME[r] ?? `Round ${r}`}</option>)}</select>}
        {(upcoming.length > 0 || shown.some((m) => m.scored)) && <ProjectionToggle />}
        <span className="muted">{playedAll.length} played, {w}-{l}-{t}{upcoming.length ? `, ${upcoming.length} scheduled` : ''}</span>
        {net != null && <span className="muted">Net Elo <Delta v={net} /></span>}
      </div>
      {upcoming.length > 0 && <><h3>Upcoming matches</h3><div className="mlist">{upcoming.map((m, i) => <MatchRow key={`u${m.eventId}-${m.matchLabel}-${i}`} m={m} team={team} files={files} />)}</div></>}
      {played.length > 0 && <>{upcoming.length > 0 && <h3>Played matches</h3>}<div className="mlist">{played.map((m, i) => <MatchRow key={`p${m.eventId}-${m.matchLabel}-${i}`} m={m} team={team} files={files} />)}</div></>}
    </div>
  );
}

function MatchRow({ m, team, files }: { m: Match; team: Team; files: Map<string, EventDetail> | null }) {
  const res = resultOf(m);
  const d = matchDeltas(m, team.team, files);
  const sides = alliancesOf(m, team.team, files);
  const mine = sides.mine;
  const { core } = useData();
  const showProj = useProjectionsOn() && !m.scored && !!core;
  const evFile = files?.get(m.eventId);
  const proj = showProj ? projectMatch(core!, m.color === 'blue' ? sides.theirs : mine, m.color === 'blue' ? mine : sides.theirs, evFile) : null;
  const played = findEventMatch(m, team.team, files);
  const call = useProjectionsOn() && m.scored && played && evFile ? callsByMatch(evFile).get(played.id) : undefined;
  return (
    <div className="mrow">
      <div className="mrow-info">
        <b>{m.matchLabel ?? ROUND_NAME[m.round ?? 0] ?? 'Match'}</b>
        <span className="muted">{FEATURES.events ? <Link to={`/event/${m.eventId}`} className="teamlink">{m.name}</Link> : m.name}</span>
        <span className="muted" style={{ fontSize: 12 }} title={m.timeEstimated ? 'Estimated time' : undefined}>{fmtMatchTime(m.scheduled, m.timeEstimated)}</span>
      </div>
      <div className="mrow-teams">
        <Alliance label={m.color === 'blue' ? 'Blue alliance' : 'Red alliance'} codes={sides.mine} deltas={d} self={team.team} />
        <Alliance label="Opponents" codes={sides.theirs} deltas={d} />
      </div>
      <div className="mrow-score">
        <span className={`chip ${!m.scored ? 'warn' : res === 'Win' ? 'ok' : res === 'Loss' ? '' : 'on'}`}>{m.scored ? res : 'Scheduled'}{m.sitting && <Surrogate />}</span>
        {m.scored ? <span className="num">{nf(m.scoreFor)} to {nf(m.scoreAgainst)}</span>
          : <>{m.field && <span className="muted">{m.field}</span>}{FEATURES.predictor && <Link className="btn sm" to={`/predict?red=${(m.color === 'blue' ? sides.theirs : mine).join(',')}&blue=${(m.color === 'blue' ? mine : sides.theirs).join(',')}`}>Predict</Link>}</>}
      </div>
      {call && <div style={{ gridColumn: '1 / -1' }}><PredictionLine call={call} mine={m.color === 'blue' ? 'blue' : 'red'} /></div>}
      {showProj && <div style={{ gridColumn: '1 / -1' }}>{proj ? <ProjectionLine p={proj} mine={m.color === 'blue' ? 'blue' : 'red'} /> : <ProjectionMissing />}</div>}
      <div className="mrow-delta"><Delta v={m.eloDelta ?? d[team.team]} size="lg" />{(m.eloDelta ?? d[team.team]) != null && <span className="muted" style={{ fontSize: 11.5 }}>Elo{m.eloAfter != null ? `, now ${nf(m.eloAfter)}` : ''}</span>}</div>
    </div>
  );
}

/** Upcoming events and scheduled matches for the Overview tab. Renders nothing when there are none. */
export function UpcomingCard({ events, detail, team, loading, files }: { events: UpcomingEvent[]; detail: TeamDetail | null; team: Team; loading: boolean; files: Map<string, EventDetail> | null }) {
  const matches = (detail ? detail.matches : []).filter((m) => !m.scored && !isStaleUnplayed(m, detail!)).sort(detail ? playOrder(detail) : () => 0).slice(0, 6);
  if (!events.length && !matches.length) return loading ? null : null;
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="row wrap" style={{ marginBottom: 8 }}><h3>{COPY.upcomingTitle}</h3><span className="spacer" />{matches.length > 0 && <ProjectionToggle />}</div>
      {events.length > 0 && (
        <div className="stack" style={{ gap: 6, marginBottom: matches.length ? 12 : 0 }}>
          {events.map((e) => (
            <div key={e.eventId} className="row wrap">
              <span className={`chip ${e.live ? 'ok' : 'on'}`}>{e.live ? 'Current' : 'Upcoming'}</span>
              {FEATURES.events ? <Link to={`/event/${e.eventId}`} className="teamlink"><b>{e.name}</b></Link> : <b>{e.name}</b>}
              <span className="muted">{[fmtRange(e.start, e.end), [e.city, e.region].filter(Boolean).join(', ')].filter(Boolean).join(' \u00B7 ')}</span>
            </div>
          ))}
        </div>
      )}
      {matches.length > 0 && <div className="mlist">{matches.map((m, i) => <MatchRow key={`${m.eventId}-${m.matchLabel}-${i}`} m={m} team={team} files={files} />)}</div>}
    </div>
  );
}

const PART_SHORT: [keyof Team, string][] = [['valueElo', 'E'], ['valueTs', 'T'], ['valueCcwm', 'C'], ['valueSolo', 'S']];
export function SimilarList({ items, empty }: { items: SimilarTeam[]; empty: string }) {
  if (!items.length) return <span className="muted">{empty}</span>;
  return (
    <>
      {items.map(({ team: s, similarity }) => (
        <div key={s.team} className="result-row" style={{ gridTemplateColumns: '1fr auto auto' }}>
          <TeamCell t={s} />
          <span className="muted" style={{ fontSize: 12.5 }} title="Elo, TrueSkill, CCWM, Solo parts of the Team Rating">{PART_SHORT.map(([k, l]) => `${l} ${s[k] ?? '\u2014'}`).join('  ')} {'\u00B7'} {similarity}% alike</span>
          <ValueBadge value={s.value} tip={false} />
        </div>
      ))}
    </>
  );
}
