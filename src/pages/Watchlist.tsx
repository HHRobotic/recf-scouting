import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { GradeChip, StarButton, TeamCell, ValueBadge } from '../components/team';
import { EmptyState, ErrorState, Skeleton } from '../components/ui';
import { normCode } from '../data/derive';
import { useData } from '../data/DataContext';
import type { Team } from '../data/types';
import { downloadCsv, nf, pct, record } from '../lib/format';
import { useIsMobile, useParams2, useTitle } from '../lib/hooks';
import { notesStore, watchStore } from '../lib/store';

export function Watchlist() {
  useTitle(`Watchlist | ${SITE_NAME}`);
  const { status, core, error, retry } = useData();
  const { get } = useParams2();
  const nav = useNavigate();
  const mobile = useIsMobile();
  const mine = watchStore.useValue();
  const notes = notesStore.useValue();
  const shared = get('teams');
  const codes = shared ? shared.split(',').filter(Boolean) : mine;
  const teams = useMemo(() => (core ? (codes.map((c) => core.byCode.get(normCode(c))).filter(Boolean) as Team[]) : []), [core, codes.join()]); // eslint-disable-line
  if (status === 'loading') return <Skeleton h={40} n={6} />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;
  const link = `${location.origin}/watchlist?teams=${codes.join(',')}`;
  return (
    <>
      <div className="page-head"><div><h1>Watchlist</h1><p>{COPY.watchlistTip}</p></div>
        <div className="row wrap">
          {shared && <button className="btn primary" onClick={() => { watchStore.set((l) => [...new Set([...l, ...codes])]); nav('/watchlist'); }}>Save to my watchlist</button>}
          {teams.length > 1 && FEATURES.compare && <button className="btn" onClick={() => nav(`/compare?teams=${teams.slice(0, 4).map((t) => t.team).join(',')}`)}>Compare first 4</button>}
          {teams.length > 0 && <button className="btn" onClick={() => navigator.clipboard?.writeText(link).catch(() => {})}>Copy share link</button>}
          {teams.length > 0 && <button className="btn" onClick={() => downloadCsv('recf-scout-watchlist.csv', ['Team', 'Name', 'Region', VALUE_LABEL, 'TrueSkill', 'Elo', 'Record', 'Win%', 'Note'], teams.map((t) => [t.team, t.name, t.region, t.value, t.tsRating, t.adjRating, record(t.wins, t.losses, t.ties), t.winPct == null ? '' : Math.round(t.winPct * 100), notes[t.team] ?? '']))}>Export CSV</button>}
          {!shared && teams.length > 0 && <button className="btn ghost" onClick={() => confirm('Remove every team from your watchlist?') && watchStore.set([])}>Clear all</button>}
        </div></div>
      {shared && <p className="muted" style={{ marginBottom: 10 }}>{COPY.watchlistShared}</p>}
      {!teams.length ? <EmptyState>{COPY.watchlistEmpty}</EmptyState> : mobile ? (
        <div className="tcards">{teams.map((t) => (
          <div key={t.team} className="tcard">
            <div className="tcard-top"><div style={{ flex: 1, minWidth: 0 }}><TeamCell t={t} star /></div><GradeChip grade={t.grade} /><ValueBadge value={t.value} /></div>
            <div className="muted" style={{ marginTop: 4 }}>{t.region}</div>
            <div className="tcard-stats"><span>TrueSkill <b>{nf(t.tsRating, 1)}</b></span><span>Elo <b>{nf(t.adjRating)}</b></span><span>{record(t.wins, t.losses, t.ties)} <b>{pct(t.winPct)}</b></span></div>
            {notes[t.team] && <p style={{ marginTop: 8, whiteSpace: 'pre-wrap', fontSize: 13 }}>{notes[t.team]}</p>}
          </div>))}</div>
      ) : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th /><th>Team</th><th>Region</th><th className="r">{VALUE_LABEL}</th><th className="r">TrueSkill</th><th className="r">Elo</th><th className="r">W-L-T</th><th className="r">Win%</th><th style={{ minWidth: 200 }}>Note</th></tr></thead><tbody>
          {teams.map((t) => (
            <tr key={t.team}><td><StarButton code={t.team} /></td><td><TeamCell t={t} /></td><td className="muted">{t.region} <GradeChip grade={t.grade} /></td>
              <td className="r"><ValueBadge value={t.value} /></td><td className="r num">{nf(t.tsRating, 1)}</td><td className="r num">{nf(t.adjRating)}</td><td className="r num">{record(t.wins, t.losses, t.ties)}</td><td className="r num">{pct(t.winPct)}</td>
              <td className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{notes[t.team] ?? ''}</td></tr>))}
        </tbody></table></div>
      )}
    </>
  );
}
