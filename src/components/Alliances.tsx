import { useMemo } from 'react';
import { COPY } from '../config/copy';
import { VALUE_LABEL } from '../config/constants';
import { buildAlliances, hasBestOfThreeFinal, type Alliance } from '../data/alliances';
import { ROUND_TAG } from '../data/bracket';
import { normCode, type Core } from '../data/derive';
import { predict } from '../data/predict';
import type { EventDetail, Team } from '../data/types';
import { nf } from '../lib/format';
import { watchStore } from '../lib/store';
import { useIsMobile } from '../lib/hooks';
import { Surrogate, TeamLink, ValueBadge } from './team';
import { EmptyState, Th } from './ui';

const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const sum = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };

function status(a: Alliance) {
  return a.status === 'champion' ? 'Champion' : a.status === 'eliminated' ? `Out in ${a.outIn ? ROUND_TAG[a.outIn] : 'playoffs'}` : 'In';
}

function Teams({ a, teams, watch }: { a: Alliance; teams: (Team | undefined)[]; watch: string[] }) {
  if (!a.teams.length) return <span className="muted">Not in a match yet</span>;
  return (
    <span className="stack" style={{ gap: 2 }}>
      {a.teams.map((c, i) => {
        const t = teams[i];
        return (
          <span key={c} className={`row ${watch.includes(c) ? 'watch-chip' : ''}`} style={{ gap: 6 }}>
            <TeamLink code={c} className="teamlink"><b className="mono">{c}</b></TeamLink>{a.surrogates.includes(c) && <Surrogate />}
            <span className="muted" style={{ fontSize: 12.5 }}>{t?.name}{i === 0 && a.teams.length > 1 ? ' (captain)' : ''}</span>
          </span>
        );
      })}
    </span>
  );
}

/** Every alliance in seed order, with its stats and its chance to win the whole bracket. The chances add up to 100%. */
export function AlliancesTab({ event, core }: { event: EventDetail; core: Core }) {
  const watch = watchStore.useValue();
  const mobile = useIsMobile();
  const lookup = (c: string) => core.byCode.get(normCode(c));
  const table = useMemo(() => {
    const winProb = (a: string[], b: string[]) => {
      const ta = a.map(lookup), tb = b.map(lookup);
      if (ta.some((t) => !t) || tb.some((t) => !t)) return 0.5; // a team with no rating is a coin flip
      return predict(ta as Team[], tb as Team[])?.red ?? 0.5;
    };
    return buildAlliances(event.matchList, winProb, { bestOfThreeFinal: hasBestOfThreeFinal(event) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, core]);
  if (!table) return <EmptyState>{COPY.alliancesEmpty}</EmptyState>;
  const max = Math.max(1, ...table.alliances.map((a) => a.titleChance));
  const rows = table.alliances.map((a) => {
    const ts = a.teams.map(lookup);
    return { a, ts, value: mean(ts.map((t) => t?.value ?? null)), elo: mean(ts.map((t) => t?.adjRating ?? null)), opr: sum(ts.map((t) => t?.oprAvg ?? null)), dpr: sum(ts.map((t) => t?.dprAvg ?? null)), ccwm: sum(ts.map((t) => t?.ccwmAvg ?? null)) };
  });
  const total = Math.round(table.alliances.reduce((s, a) => s + a.titleChance, 0) * 10) / 10;
  const Chance = ({ a }: { a: Alliance }) => (
    <span className="chance"><span className="chance-bar" aria-hidden="true"><i style={{ width: `${(a.titleChance / max) * 100}%` }} /></span><b className="num">{a.titleChance.toFixed(1)}%</b></span>
  );

  return (
    <>
      <p className="muted" style={{ marginBottom: 10, maxWidth: '80ch' }}>{COPY.alliancesIntro(table.size, table.finalWinsNeeded)}</p>
      {mobile ? (
        <div className="tcards">
          {rows.map(({ a, ts, value, elo, opr, ccwm }) => (
            <div key={a.seed} className={`tcard ${a.status === 'champion' ? 'champ' : ''} ${a.status === 'eliminated' ? 'out' : ''}`}>
              <div className="tcard-top"><span className="seedbig num">{a.seed}</span><div style={{ flex: 1, minWidth: 0 }}><Teams a={a} teams={ts} watch={watch} /></div><Chance a={a} /></div>
              <div className="tcard-stats"><span>{status(a)}</span><span>Series <b>{a.seriesWon}-{a.seriesLost}</b></span></div>
              <details><summary>Alliance stats</summary><div className="kv"><span>Avg {VALUE_LABEL}</span><span>{nf(value, 1)}</span><span>Avg Elo</span><span>{nf(elo)}</span><span>Combined OPR</span><span>{nf(opr, 1)}</span><span>Combined CCWM</span><span>{nf(ccwm, 1)}</span></div></details>
            </div>
          ))}
          <p className="muted" style={{ textAlign: 'center' }}>Total {total.toFixed(1)}%</p>
        </div>
      ) : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr>
            <Th right>Seed</Th><Th>Alliance</Th><Th right info={COPY.allianceAvgTip}>{`Avg ${VALUE_LABEL}`}</Th><Th right>Avg Elo</Th>
            <Th right info={COPY.allianceCombinedTip}>OPR</Th><Th right>DPR</Th><Th right>CCWM</Th><Th right>Series</Th><Th>Status</Th><Th info={COPY.allianceTitleTip}>Title chance</Th>
          </tr></thead>
          <tbody>
            {rows.map(({ a, ts, value, elo, opr, dpr, ccwm }) => (
              <tr key={a.seed} className={`${a.status === 'champion' ? 'champ' : ''} ${a.status === 'eliminated' ? 'out' : ''}`}>
                <td className="r num"><b>{a.seed}</b></td><td><Teams a={a} teams={ts} watch={watch} /></td>
                <td className="r"><ValueBadge value={value == null ? null : Math.round(value)} /></td><td className="r num">{nf(elo)}</td>
                <td className="r num">{nf(opr, 1)}</td><td className="r num">{nf(dpr, 1)}</td><td className="r num">{nf(ccwm, 1)}</td>
                <td className="r num">{a.seriesWon}-{a.seriesLost}</td><td>{status(a)}</td><td><Chance a={a} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={9} className="r muted">Total</td><td><b className="num">{total.toFixed(1)}%</b></td></tr></tfoot>
        </table></div>
      )}
    </>
  );
}
