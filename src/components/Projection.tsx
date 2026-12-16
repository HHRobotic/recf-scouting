import { prefsStore } from '../lib/store';
import type { Projection } from '../data/projection';
import type { MatchCall } from '../data/eventModel';
import { COPY } from '../config/copy';
import { InfoTip } from './ui';
import { Confidence } from './Confidence';

export const useProjectionsOn = () => prefsStore.useValue().projections !== false; // on unless switched off

export function ProjectionToggle() {
  const on = useProjectionsOn();
  return (
    <label className="check" title={COPY.projectionTip}>
      <input type="checkbox" checked={on} onChange={(e) => prefsStore.set((p) => ({ ...p, projections: e.target.checked }))} /> Show predictions
    </label>
  );
}

function ChanceBar({ red }: { red: number }) {
  return <span role="img" aria-label={`Red ${red}%, Blue ${100 - red}%`} style={{ display: 'flex', flexBasis: '100%', height: 5, borderRadius: 3, overflow: 'hidden' }}><i style={{ width: `${red}%`, background: 'var(--side-red)' }} /><i style={{ flex: 1, background: 'var(--side-blue)' }} /></span>;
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
      <ChanceBar red={p.redWin} />
      {mine ? <span><b className={`num ${me.w >= 50 ? 'fav' : ''}`}>~{me.w}%</b> win chance</span>
        : <span><span style={{ color: 'var(--side-red)' }}>Red</span> <b className="num">~{p.redWin}%</b> {'\u00B7'} <span style={{ color: 'var(--side-blue)' }}>Blue</span> <b className="num">~{p.blueWin}%</b></span>}
      {score}
      <Confidence redPct={p.redWin} />
      {p.eventWeight > 0 && <span className="muted">{Math.round(p.eventWeight * 100)}% from this event</span>}
      <InfoTip text={COPY.projectionTip} label="About projections" />
    </div>
  );
}

/**
 * What the model said BEFORE a match that has been played, and whether it was right.
 * Pass `mine` to speak from one alliance's side, as on a team's own page.
 */
export function PredictionLine({ call, mine }: { call: MatchCall; mine?: 'red' | 'blue' }) {
  const redPct = Math.round(call.p * 100);
  const result = call.winner == null ? 'Tie' : call.correct == null ? 'No call' : call.correct ? 'Called it' : 'Missed it';
  return (
    <div className="proj" aria-label="Prediction made before the match">
      <span className="proj-tag">Predicted</span>
      <ChanceBar red={redPct} />
      <Confidence redPct={redPct} />
      {mine
        ? <span><b className="num">{mine === 'red' ? redPct : 100 - redPct}%</b> win chance</span>
        : <span><span style={{ color: 'var(--side-red)' }}>Red</span> <b className="num">{redPct}%</b> {'\u00B7'} <span style={{ color: 'var(--side-blue)' }}>Blue</span> <b className="num">{100 - redPct}%</b></span>}
      <span>~{mine === 'blue' ? call.proj.blue : call.proj.red} to ~{mine === 'blue' ? call.proj.red : call.proj.blue}, off by {Math.abs(call.proj.red - call.final.red) + Math.abs(call.proj.blue - call.final.blue)} points</span>
      <span className={`chip ${call.correct ? 'ok' : call.correct === false ? 'warn' : ''}`}>{result}</span>
      {call.weight > 0 && <span className="muted">{Math.round(call.weight * 100)}% from this event</span>}
      <InfoTip text={COPY.predictionTip} label="About this prediction" />
    </div>
  );
}
