import { prefsStore } from '../lib/store';
import type { Projection } from '../data/projection';
import { COPY } from '../config/copy';
import { InfoTip } from './ui';

export const useProjectionsOn = () => prefsStore.useValue().projections !== false; // on unless switched off

export function ProjectionToggle() {
  const on = useProjectionsOn();
  return (
    <label className="check" title={COPY.projectionTip}>
      <input type="checkbox" checked={on} onChange={(e) => prefsStore.set((p) => ({ ...p, projections: e.target.checked }))} /> Show projections
    </label>
  );
}

export function ProjectionMissing() {
  return <div className="proj"><span className="proj-tag">Projection</span><span className="muted">{COPY.projectionMissing}</span></div>;
}

/**
 * Win chances and a rough score for an unplayed match. Everything here is an estimate, so numbers carry a "~".
 * Pass `mine` ('red' or 'blue') to lead with one alliance, as on a team's own page.
 */
export function ProjectionLine({ p, mine }: { p: Projection; mine?: 'red' | 'blue' }) {
  const side = mine ?? 'red';
  const me = side === 'red' ? { w: p.redWin, s: p.redScore } : { w: p.blueWin, s: p.blueScore };
  const them = side === 'red' ? { w: p.blueWin, s: p.blueScore } : { w: p.redWin, s: p.redScore };
  const score = me.s != null && them.s != null ? <span>{' \u00B7 '}~{me.s} to ~{them.s}</span> : null;
  return (
    <div className="proj" aria-label="Projection, an estimate">
      <span className="proj-tag">Projection</span>
      {mine ? <span><b className={`num ${me.w >= 50 ? 'fav' : ''}`}>~{me.w}%</b> win chance</span>
        : <span><span style={{ color: 'var(--side-red)' }}>Red</span> <b className="num">~{p.redWin}%</b> {'\u00B7'} <span style={{ color: 'var(--side-blue)' }}>Blue</span> <b className="num">~{p.blueWin}%</b></span>}
      {score}
      <span className="muted">{p.confidence} confidence</span>
      <InfoTip text={COPY.projectionTip} label="About projections" />
    </div>
  );
}
