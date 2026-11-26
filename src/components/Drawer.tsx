import { useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { VALUE_LABEL, VALUE_PARTS } from '../config/constants';
import { FEATURES } from '../config/features';
import { rankLine, tierFor, type Core } from '../data/derive';
import type { Team } from '../data/types';
import { nf, pct, record } from '../lib/format';
import { GradeChip, PartBar, RankText, StarButton, TeamCell, ValueBadge } from './team';
import { Icon } from './ui';

export function Drawer({ team, core, onClose, onCompare }: { team: Team; core: Core; onClose: () => void; onCompare: (code: string) => void }) {
  const nav = useNavigate();
  const loc = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('keydown', k); prev?.focus?.(); };
  }, [onClose]);
  const r = rankLine(core, team, 'ts');
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`${team.team} preview`} tabIndex={-1} ref={ref}>
        <div className="row">
          <TeamCell t={team} link={false} />
          <GradeChip grade={team.grade} />
          <span className="spacer" />
          <StarButton code={team.team} />
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="muted">{team.region}</div>
        <div className="row"><ValueBadge value={team.value} size="m" tier /></div>
        <div className="stack" style={{ gap: 4 }}>
          <RankText label="TrueSkill" r={r} t={team} />
          <span className="rankline">{tierFor(team.value) ? `${VALUE_LABEL}: ${tierFor(team.value)}` : ''}</span>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          {VALUE_PARTS.map((p) => <PartBar key={p.key} label={p.label} weight={p.weight} v={team[p.key]} />)}
        </div>
        <div className="kv">
          <span>TrueSkill</span><span>{nf(team.tsRating, 1)}</span>
          <span>Elo</span><span>{nf(team.adjRating)}</span>
          <span>Record (W-L-T)</span><span>{record(team.wins, team.losses, team.ties)}</span>
          <span>Win rate</span><span>{pct(team.winPct)}</span>
          <span>Events / Matches</span><span>{team.events} / {team.matches}</span>
          <span>Solo combined</span><span>{team.score != null ? `${team.score} (${team.coding} coding, ${team.driving} driving)` : '\u2014'}</span>
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={() => nav(`/team/${encodeURIComponent(team.team)}`, { state: { from: loc.pathname + loc.search, label: 'Ratings' } })}>Open team page</button>
          {FEATURES.compare && <button className="btn" onClick={() => onCompare(team.team)}>Compare</button>}
        </div>
      </aside>
    </>
  );
}
