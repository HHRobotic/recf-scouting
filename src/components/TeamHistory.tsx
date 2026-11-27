import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURES } from '../config/features';
import { COPY } from '../config/copy';
import type { SimilarTeam } from '../data/derive';
import type { Team, TeamDetail } from '../data/types';
import { fmtDateTime, nf } from '../lib/format';
import { LineChart } from './charts';
import { Delta, TeamCell, TeamLink, ValueBadge } from './team';
import { EmptyState } from './ui';

type Match = TeamDetail['matches'][number];
const byTime = (a: Match, b: Match) => (a.scheduled ?? '').localeCompare(b.scheduled ?? '');
const shortDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

/** Elo over time. Uses the rating after every match when published, otherwise the rating after each event. */
export function EloChart({ detail }: { detail: TeamDetail }) {
  const perMatch = useMemo(() => [...detail.matches].filter((m) => m.eloAfter != null).sort(byTime), [detail]);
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
      <span className="ally-teams">{codes.map((c) => <span key={c} className="mono"><TeamLink code={c}>{c}</TeamLink><Delta v={deltas[c]} /></span>)}{self && <span className="mono"><b>{self}</b></span>}</span>
    </div>
  );
}

/** Every match this team has played, newest first, with the Elo it won or lost. */
export function MatchHistory({ detail, team }: { detail: TeamDetail | null; team: Team }) {
  const [ev, setEv] = useState('');
  const [round, setRound] = useState('');
  const list = useMemo(() => (detail ? [...detail.matches].sort(byTime).reverse() : []), [detail]);
  if (!detail || !detail.matches.length) {
    return <EmptyState title={COPY.emptyMatches}>{!detail && <span style={{ maxWidth: 440 }}>{COPY.matchHistoryMissing}</span>}</EmptyState>;
  }
  const rounds = [...new Set(detail.matches.map((m) => m.round).filter((r): r is number => r != null))];
  const shown = list.filter((m) => (!ev || m.eventId === ev) && (!round || String(m.round) === round));
  const played = shown.filter((m) => m.scored);
  const w = shown.filter((m) => resultOf(m) === 'Win').length, l = shown.filter((m) => resultOf(m) === 'Loss').length, t = shown.filter((m) => resultOf(m) === 'Tie').length;
  const net = shown.some((m) => m.eloDelta != null) ? shown.reduce((a, m) => a + (m.eloDelta ?? 0), 0) : null;
  return (
    <div className="stack">
      <div className="filters">
        <select className="select" aria-label="Filter by event" value={ev} onChange={(e) => setEv(e.target.value)}><option value="">All events</option>{detail.events.map((e) => <option key={e.eventId} value={e.eventId}>{e.name}</option>)}</select>
        {rounds.length > 0 && <select className="select" aria-label="Filter by round" value={round} onChange={(e) => setRound(e.target.value)}><option value="">All rounds</option>{rounds.map((r) => <option key={r} value={r}>{ROUND_NAME[r] ?? `Round ${r}`}</option>)}</select>}
        <span className="muted">{played.length} played, {w}-{l}-{t}{shown.length > played.length ? `, ${shown.length - played.length} scheduled` : ''}</span>
        {net != null && <span className="muted">Net Elo <Delta v={net} /></span>}
      </div>
      <div className="mlist">
        {shown.map((m, i) => {
          const res = resultOf(m);
          const d = m.deltas ?? {};
          return (
            <div className="mrow" key={`${m.eventId}-${m.matchLabel}-${i}`}>
              <div className="mrow-info">
                <b>{m.matchLabel ?? ROUND_NAME[m.round ?? 0] ?? 'Match'}</b>
                <span className="muted">{FEATURES.events ? <Link to={`/event/${m.eventId}`} className="teamlink">{m.name}</Link> : m.name}</span>
                <span className="muted" style={{ fontSize: 12 }}>{fmtDateTime(m.scheduled)}</span>
              </div>
              <div className="mrow-teams">
                <Alliance label={m.color === 'blue' ? 'Blue alliance' : 'Red alliance'} codes={m.partners} deltas={d} self={team.team} />
                <Alliance label="Opponents" codes={m.opponents} deltas={d} />
              </div>
              <div className="mrow-score"><span className={`chip ${!m.scored ? 'warn' : res === 'Win' ? 'ok' : res === 'Loss' ? '' : 'on'}`}>{m.scored ? res : 'Scheduled'}{m.sitting ? ' (surrogate)' : ''}</span>{m.scored ? <span className="num">{nf(m.scoreFor)} to {nf(m.scoreAgainst)}</span> : m.field && <span className="muted">{m.field}</span>}</div>
              <div className="mrow-delta"><Delta v={m.eloDelta ?? d[team.team]} size="lg" />{(m.eloDelta ?? d[team.team]) != null && <span className="muted" style={{ fontSize: 11.5 }}>Elo{m.eloAfter != null ? `, now ${nf(m.eloAfter)}` : ''}</span>}</div>
            </div>
          );
        })}
      </div>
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
