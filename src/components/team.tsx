import { Link, useLocation } from 'react-router-dom';
import { BADGE_STEPS, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { PAGE_LABELS } from '../config/nav';
import { badgeStep, confidenceDots, gradeShort, tierFor, type RankLine } from '../data/derive';
import type { Team } from '../data/types';
import { toggleWatch, watchStore } from '../lib/store';
import { Icon, InfoTip, Tip } from './ui';

void BADGE_STEPS;

export function ValueBadge({ value, size = 's', tier = false, tip = true }: { value: number | null; size?: 's' | 'm' | 'l'; tier?: boolean; tip?: boolean }) {
  if (value == null) return <span className="vbadge s none" aria-label={`${VALUE_LABEL} not available`}>{'\u2014'}</span>;
  const label = tierFor(value);
  const el = (
    <span className={`vbadge ${size}`} data-step={badgeStep(value)} aria-label={`${VALUE_LABEL} ${value}, ${label}`}>
      {value}{tier && <span className="tier">{label}</span>}
    </span>
  );
  return tip ? <Tip text={COPY.valueTip}>{el}</Tip> : el;
}

export const GradeChip = ({ grade }: { grade: string | null }) => (grade ? <span className="gchip" title={grade}>{gradeShort(grade)}</span> : null);

export function StarButton({ code }: { code: string }) {
  const list = watchStore.useValue();
  const on = list.includes(code);
  return (
    <button className="star" type="button" aria-pressed={on} aria-label={on ? `Remove ${code} from watchlist` : `Add ${code} to watchlist`}
      onClick={(e) => { e.stopPropagation(); toggleWatch(code); }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>
    </button>
  );
}

export const ProvisionalDot = () => <Tip text={COPY.provTip}><span className="provdot" role="img" aria-label="Provisional" /></Tip>;
export function ConfidenceDots({ team }: { team: Team }) {
  const n = confidenceDots(team);
  return <span className="cdots" role="img" aria-label={`Confidence ${n} of 3`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span>;
}

/** A link to a team page that remembers where you came from, so "Back to ..." works. */
export function TeamLink({ code, children, className }: { code: string; children: React.ReactNode; className?: string }) {
  const loc = useLocation();
  const key = Object.keys(PAGE_LABELS).find((p) => loc.pathname.startsWith(p));
  return (
    <Link to={`/team/${encodeURIComponent(code)}`} className={className} onClick={(e) => e.stopPropagation()}
      state={{ from: loc.pathname + loc.search, label: key ? PAGE_LABELS[key] : null }}>
      {children}
    </Link>
  );
}

export function TeamCell({ t, link = true, star = false }: { t: { team: string; name: string; provisional?: boolean }; link?: boolean; star?: boolean }) {
  const inner = (
    <span className="teamcell">
      <span className="code">{t.team}{t.provisional && <ProvisionalDot />}</span>
      <span className="nm" title={t.name}>{t.name}</span>
    </span>
  );
  return (
    <span className="row" style={{ minWidth: 0 }}>
      {star && <StarButton code={t.team} />}
      {link ? <TeamLink code={t.team} className="teamlink">{inner}</TeamLink> : inner}
    </span>
  );
}

/** "TrueSkill #212 overall, #14 Texas HS" */
export function RankText({ label, r, t }: { label: string; r: RankLine; t: Team }) {
  if (r.overall == null && r.region == null) return <span className="rankline">{label}: not ranked yet</span>;
  const g = gradeShort(t.grade);
  return (
    <span className="rankline">
      {label} {r.overall != null ? `#${r.overall} overall` : ''}{r.region != null ? `${r.overall != null ? ', ' : ' '}#${r.region} ${t.region}${g ? ' ' + g : ''}` : ''}
    </span>
  );
}

export function PartBar({ label, v, weight }: { label: string; v: number | null; weight: number }) {
  return (
    <div className="pbar">
      <span>{label} <span className="muted">{weight}%</span></span>
      <div className="track"><div className="fill" style={{ width: `${v ?? 0}%`, opacity: v == null ? 0.2 : 1 }} /></div>
      <span className="right num">{v ?? '\u2014'}</span>
    </div>
  );
}

export const IconStar = () => <Icon name="star" size={15} />;
export { InfoTip };

/** "+12.4" in green, "-8.1" in red. Renders nothing when the change is not published. */
export function Delta({ v, size = 'sm' }: { v: number | null | undefined; size?: 'sm' | 'lg' }) {
  if (v == null) return null;
  const r = Math.round(v * 10) / 10;
  const cls = r > 0 ? 'up' : r < 0 ? 'down' : 'flat';
  return <span className={`delta ${size} ${cls}`} title="Elo change">{r > 0 ? '+' : r < 0 ? '\u2212' : ''}{Math.abs(r).toFixed(1)}</span>;
}

/** An asterisk marking a surrogate team. The word appears only on hover and for screen readers. */
export function Surrogate() {
  return <span className="sur" role="img" aria-label="Surrogate team" title="Surrogate team">*</span>;
}
