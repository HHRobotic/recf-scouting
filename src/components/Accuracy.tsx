import { COPY } from '../config/copy';
import type { Accuracy, AllianceLookBack, Tally } from '../data/eventModel';
import { InfoTip } from './ui';

const pct = (t: Tally) => (t.n ? `${Math.round((t.correct / t.n) * 100)}%` : '\u2014');
const frac = (t: Tally) => `${t.correct} of ${t.n}`;

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className="stat"><div className="v">{value}</div><div className="l">{label}</div>{sub && <div className="l" style={{ marginTop: 2 }}>{sub}</div>}</div>;
}

/** How often the model called the matches of a finished event, measured several ways. */
export function AccuracyCard({ a }: { a: Accuracy }) {
  if (!a.decided) return null;
  const extra = a.all.correct - a.allLong.correct;
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h3 style={{ marginBottom: 10 }}>{COPY.accuracyTitle} <InfoTip text={COPY.accuracyTip} label="About these accuracy numbers" /></h3>
      <div className="stat-row" style={{ marginBottom: 8 }}>
        <Tile label="Matches called right" value={pct(a.all)} sub={frac(a.all)} />
        {a.score != null && <Tile label="Accuracy score" value={`${Math.round(a.score * 100)}`} sub="out of 100. Right winner scores full; close or unsure misses score part" />}
        <Tile label="Qualification" value={pct(a.quals)} sub={frac(a.quals)} />
        <Tile label="Playoffs" value={pct(a.playoffs)} sub={frac(a.playoffs)} />
        <Tile label="Confident calls (70%+)" value={pct(a.confident)} sub={frac(a.confident)} />
        <Tile label="Before event form" value={pct(a.allLong)} sub={frac(a.allLong)} />
        {a.brier != null && <Tile label="Error score (lower is better)" value={a.brier.toFixed(3)} sub={a.brierLong != null ? `Before event form ${a.brierLong.toFixed(3)}` : undefined} />}
      </div>
      <p className="muted" style={{ fontSize: 13 }}>{COPY.accuracyEventNote(extra)}{a.ties ? ` ${a.ties} tie${a.ties === 1 ? '' : 's'} not counted.` : ''}</p>
    </div>
  );
}

/** How the pre-playoff prediction for the alliances turned out. Only meaningful once the final is decided. */
export function AllianceAccuracyCard({ lb }: { lb: AllianceLookBack }) {
  if (!lb.complete || !lb.champion) return null;
  const c = lb.champion;
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3 style={{ marginBottom: 10 }}>{COPY.allianceAccuracyTitle}</h3>
      <div className="stat-row" style={{ marginBottom: 8 }}>
        <Tile label="Champion's chance before playoffs" value={`${c.chance.toFixed(1)}%`} sub={`Alliance ${c.seed}, the #${c.rank} favorite`} />
        <Tile label="Series won by the favorite" value={pct(lb.favorites)} sub={frac(lb.favorites)} />
        {lb.missRounds != null && <Tile label="Average miss, in rounds" value={lb.missRounds.toFixed(2)} sub="rounds won vs expected" />}
        <Tile label="Within one round" value={pct(lb.withinOne)} sub={`${frac(lb.withinOne)} alliances`} />
      </div>
    </div>
  );
}
