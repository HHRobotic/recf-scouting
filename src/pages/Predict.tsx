import { useMemo } from 'react';
import { ALLIANCE_SIZE, ENSEMBLE_ELO_WEIGHT, SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { TeamInput } from '../components/TeamInput';
import { EmptyState, ErrorState, Skeleton, Tip } from '../components/ui';
import { normCode } from '../data/derive';
import { useData } from '../data/DataContext';
import { predict } from '../data/predict';
import type { Team } from '../data/types';
import { nf } from '../lib/format';
import { useParams2, useTitle } from '../lib/hooks';

const slots = (v: string | null) => Array.from({ length: ALLIANCE_SIZE }, (_, i) => (v ?? '').split(',')[i]?.trim() ?? '');
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const p = (x: number | null) => (x == null ? '\u2014' : `${Math.round(x * 100)}%`);

export function Predict() {
  useTitle(`Match Predictor | ${SITE_NAME}`);
  const { status, core, error, retry } = useData();
  const { get, set } = useParams2();
  const red = slots(get('red')), blue = slots(get('blue'));
  const found = (arr: string[]) => (core ? (arr.map((c) => core.byCode.get(normCode(c))).filter(Boolean) as Team[]) : []);
  const R = found(red), B = found(blue);
  const pred = useMemo(() => (R.length && B.length ? predict(R, B) : null), [R.map((t) => t.team).join(), B.map((t) => t.team).join()]); // eslint-disable-line
  if (status === 'loading') return <Skeleton h={50} n={5} />;
  if (status === 'error' || !core) return <ErrorState onRetry={retry} detail={error} />;

  const setSlot = (side: 'red' | 'blue', i: number, v: string) => { const a = side === 'red' ? [...red] : [...blue]; a[i] = v; set({ [side]: a.join(',').replace(/,+$/, '') || null }); };
  const info = (t: Team | null, typed: string) => (
    <div className={`info-line ${!t && typed.trim() ? 'bad' : ''}`}>{t ? `${t.name}, ${t.region}` : typed.trim() ? COPY.predictNoTeam : ''}</div>
  );
  const card = (side: 'red' | 'blue', arr: string[]) => (
    <div className={`card alliance-card ${side}`}>
      <h2>{side === 'red' ? 'Red alliance' : 'Blue alliance'}</h2>
      {arr.map((v, i) => <div className="slot" key={i}><TeamInput core={core} value={v} onChange={(x) => setSlot(side, i, x)} label={`${side === 'red' ? 'Red' : 'Blue'} team ${i + 1}`} info={info} /></div>)}
    </div>
  );
  const pr = pred ? Math.round(pred.red * 100) : null;
  const rows: [string, string, string][] = [
    ['Average Elo', nf(avg(R.map((t) => t.rating))), nf(avg(B.map((t) => t.rating)))],
    ['Average TrueSkill', nf(avg(R.map((t) => t.tsRating)), 1), nf(avg(B.map((t) => t.tsRating)), 1)],
    [`Average ${VALUE_LABEL}`, nf(avg(R.map((t) => t.value)), 1), nf(avg(B.map((t) => t.value)), 1)],
    ['Elo only', p(pred?.eloOnly ?? null), p(pred?.eloOnly != null ? 1 - pred.eloOnly : null)],
    ['TrueSkill only', p(pred?.tsOnly ?? null), p(pred?.tsOnly != null ? 1 - pred.tsOnly : null)],
  ];
  return (
    <>
      <div className="page-head"><div><h1>{COPY.predictTitle}</h1><p>{COPY.predictIntro}</p></div></div>
      <div className="alliances">{card('red', red)}{card('blue', blue)}</div>
      <div className="card" aria-live="polite">
        {!pred ? <EmptyState>Enter at least one team on each side to see an estimate.</EmptyState> : (<>
          <div className="headline">{pred.headline}</div>
          <div className="muted" style={{ margin: '2px 0 10px' }}>Estimated chance to win</div>
          <div className="bigsplit" role="img" aria-label={`Red ${pr} percent, Blue ${100 - pr!} percent`}>
            <div className={`r ${pred.favored === 'red' ? 'fav' : ''}`} style={{ width: `${pr}%`, minWidth: 64 }}>Red {pr}%</div>
            <div className={`b ${pred.favored === 'blue' ? 'fav' : ''}`} style={{ width: `${100 - pr!}%`, minWidth: 64 }}>Blue {100 - pr!}%</div>
          </div>
          <p style={{ marginTop: 12 }}><Tip text={COPY.predictConfidence}><b>Confidence: {pred.confidence}</b></Tip> <span className="muted">The teams have played at least {pred.minMatches} matches each.</span></p>
          <div className="warns">{pred.poolMix && <span>{COPY.predictPool}</span>}{pred.provisional && <span>{COPY.predictProvisional}</span>}{pred.duplicate && <span>{COPY.predictDuplicate}</span>}</div>
        </>)}
        <div style={{ marginTop: 18 }}>
          <h3>How this is estimated</h3>
          <p className="muted" style={{ margin: '4px 0 10px', maxWidth: '75ch' }}>{COPY.predictMethod}{ENSEMBLE_ELO_WEIGHT !== 0.5 ? ` Elo counts for ${Math.round(ENSEMBLE_ELO_WEIGHT * 100)}%.` : ''}</p>
          <div className="tbl-wrap" style={{ maxWidth: 520 }}><table className="tbl"><thead><tr><th /><th className="r">Red</th><th className="r">Blue</th></tr></thead><tbody>{rows.map(([l, a, b]) => <tr key={l}><td>{l}</td><td className="r num">{a}</td><td className="r num">{b}</td></tr>)}</tbody></table></div>
        </div>
      </div>
    </>
  );
}
