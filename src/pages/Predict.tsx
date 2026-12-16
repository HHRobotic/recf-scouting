import { Confidence } from '../components/Confidence';
import { useMemo } from 'react';
import { ALLIANCE_SIZE, ENSEMBLE_ELO_WEIGHT, SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { TeamInput } from '../components/TeamInput';
import { EmptyState, ErrorState, InfoTip, Skeleton } from '../components/ui';
import { normCode } from '../data/derive';
import { useData } from '../data/DataContext';
import { predict } from '../data/predict';
import type { Team } from '../data/types';
import { nf } from '../lib/format';
import { Delta } from '../components/team';
import { useParams2, useTitle } from '../lib/hooks';

const slots = (v: string | null) => Array.from({ length: ALLIANCE_SIZE }, (_, i) => (v ?? '').split(',')[i]?.trim() ?? '');
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const p = (x: number | null) => (x == null ? '\u2014' : `${Math.round(x * 100)}%`);

export function Predict() {
  useTitle('RECF Achieve Match Predictor | RECF Scouting', 'Choose two alliances of RECF Achieve teams to estimate which one is more likely to win.');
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
          <div className="bigsplit" role="img" aria-label={`Red ${pr} percent, Blue ${100 - pr!} percent. Likely range for Red ${pred.range.lo} to ${pred.range.hi} percent.`}>
            <div className={`seg-r ${pred.favored === 'red' ? 'fav' : ''}`} style={{ width: `${pr}%` }}>Red {pr}%</div>
            <div className={`seg-b ${pred.favored === 'blue' ? 'fav' : ''}`} style={{ width: `${100 - pr!}%` }}>Blue {100 - pr!}%</div>
            <div className="range" style={{ left: `${pred.range.lo}%`, width: `${Math.max(pred.range.hi - pred.range.lo, 1)}%` }} />
            <div className="mid" style={{ left: `${pr}%` }} />
          </div>
          <div className="range-key"><i /><span>Likely range: Red {pred.range.lo}% to {pred.range.hi}%, Blue {100 - pred.range.hi}% to {100 - pred.range.lo}%</span><InfoTip text={COPY.predictRange} label="About the range" /></div>
          <p style={{ marginTop: 12 }}><Confidence redPct={Math.round(pred.red * 100)} /> <span className="muted">The teams have played at least {pred.minMatches} matches each.</span></p>
          <div className="warns">{pred.poolMix && <span>{COPY.predictPool}</span>}{pred.provisional && <span>{COPY.predictProvisional}</span>}{pred.duplicate && <span>{COPY.predictDuplicate}</span>}</div>
        </>)}
        {pred?.score && (
          <div style={{ marginTop: 18 }}>
            <h3>Estimated score <InfoTip text={COPY.predictScore} label="About the score estimate" /></h3>
            <div className="scorebox" role="img" aria-label={`Estimated score: Red ${Math.round(pred.score.red)}, Blue ${Math.round(pred.score.blue)}`}>
              <div className="sb red"><span className="sb-l">Red</span><span className="sb-n num">{Math.round(pred.score.red)}</span></div>
              <span className="sb-to muted">to</span>
              <div className="sb blue"><span className="sb-l">Blue</span><span className="sb-n num">{Math.round(pred.score.blue)}</span></div>
            </div>
          </div>
        )}
        {pred?.elo && (
          <div style={{ marginTop: 18 }}>
            <h3>Elo change <InfoTip text={COPY.predictElo} label="About the Elo change" /></h3>
            <div className="tbl-wrap" style={{ maxWidth: 520, marginTop: 6 }}><table className="tbl small"><thead><tr><th>Team</th><th className="r">If Red wins</th><th className="r">If Blue wins</th></tr></thead><tbody>
              {pred.elo.map((c) => <tr key={c.team.team}><td><b className="mono">{c.team.team}</b> <span className="muted">{c.side === 'red' ? 'Red' : 'Blue'}</span></td><td className="r"><Delta v={c.ifRedWins} /></td><td className="r"><Delta v={c.ifBlueWins} /></td></tr>)}
            </tbody></table></div>
          </div>
        )}
        <div style={{ marginTop: 18 }}>
          <h3>How this is estimated</h3>
          <p className="muted" style={{ margin: '4px 0 10px', maxWidth: '75ch' }}>{COPY.predictMethod}{ENSEMBLE_ELO_WEIGHT !== 0.5 ? ` Elo counts for ${Math.round(ENSEMBLE_ELO_WEIGHT * 100)}%.` : ''}</p>
          <div className="tbl-wrap" style={{ maxWidth: 520 }}><table className="tbl small"><thead><tr><th /><th className="r">Red</th><th className="r">Blue</th></tr></thead><tbody>{rows.map(([l, a, b]) => <tr key={l}><td>{l}</td><td className="r num">{a}</td><td className="r num">{b}</td></tr>)}</tbody></table></div>
        </div>
      </div>
    </>
  );
}
