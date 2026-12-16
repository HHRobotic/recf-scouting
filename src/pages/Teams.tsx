import { useMemo, useState } from 'react';
import { RECENT_MAX, SITE_NAME } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { Icon, ErrorState, TableSkeleton, EmptyState } from '../components/ui';
import { GradeChip, TeamCell, TeamLink, ValueBadge } from '../components/team';
import { normCode, searchTeams, type Core } from '../data/derive';
import { useData } from '../data/DataContext';
import type { Team } from '../data/types';
import { useTitle } from '../lib/hooks';
import { prefsStore, recentStore, watchStore } from '../lib/store';
import { nf } from '../lib/format';

function Row({ t, core }: { t: Team; core: Core }) {
  const rank = core.overall('ts').get(normCode(t.team));
  return (
    <TeamLink code={t.team} className="result-row">
      <TeamCell t={t} link={false} />
      <span className="muted" style={{ fontSize: 13 }}>{t.region} <GradeChip grade={t.grade} /> {rank ? <span> TrueSkill #{nf(rank)}</span> : null}</span>
      <ValueBadge value={t.value} tip={false} />
    </TeamLink>
  );
}
function List({ title, teams, core }: { title: string; teams: Team[]; core: Core }) {
  if (!teams.length) return null;
  return <section className="sect"><h2>{title}</h2><div className="card list-card">{teams.map((t) => <Row key={t.team} t={t} core={core} />)}</div></section>;
}

export function Teams() {
  useTitle('RECF Achieve Teams | RECF Scouting', 'Search RECF Achieve teams by number or name to see their record, rating, and events.');
  const { status, core, error, retry } = useData();
  const [q, setQ] = useState('');
  const recent = recentStore.useValue();
  const watch = watchStore.useValue();
  const prefs = prefsStore.useValue();
  const results = useMemo(() => (core && q.trim() ? searchTeams(core, q, 12) : []), [core, q]);
  if (status === 'loading') return <TableSkeleton />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;

  const pick = (codes: string[]) => codes.map((c) => core.byCode.get(normCode(c))).filter(Boolean) as Team[];
  const top = prefs.region ? core.teams.filter((t) => t.region === prefs.region && !t.provisional).sort((a, b) => (a.tsRank ?? 1e9) - (b.tsRank ?? 1e9)).slice(0, 5) : [];
  return (
    <>
      <div className="page-head"><div><h1>{COPY.teamsLandingTitle}</h1></div></div>
      <div className="search-field bigsearch">
        <Icon name="search" size={20} />
        <input className="input" autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={COPY.teamsSearchPlaceholder} aria-label="Search teams" />
      </div>
      {q.trim() ? (
        results.length ? <div className="card list-card" style={{ maxWidth: 720, margin: '0 auto' }}>{results.map((t) => <Row key={t.team} t={t} core={core} />)}</div>
          : <EmptyState>{COPY.notFoundTeam}</EmptyState>
      ) : (
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <List title="Recently viewed" teams={pick(recent.slice(0, RECENT_MAX))} core={core} />
          {FEATURES.watchlist && <List title="Watchlist" teams={pick(watch)} core={core} />}
          <List title={`Top teams in ${prefs.region}`} teams={top} core={core} />
          {!recent.length && !watch.length && !top.length && <p className="muted" style={{ textAlign: 'center' }}>{COPY.tagline}</p>}
        </div>
      )}
    </>
  );
}
