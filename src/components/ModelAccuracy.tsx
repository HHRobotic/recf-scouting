import { useEffect, useState } from 'react';
import { loadAccuracy, type AccuracyRow } from '../data/load';

const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '\u2014');

/** Overall and per-region match prediction accuracy, published by the data repo. Hidden until the file exists. */
export function ModelAccuracy() {
  const [data, setData] = useState<{ overall: AccuracyRow; regions: AccuracyRow[] } | null>(null);
  useEffect(() => { loadAccuracy().then(setData).catch(() => setData(null)); }, []);
  if (!data?.overall?.matches) return null;
  const o = data.overall;
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h3>Prediction accuracy</h3>
      <p>The model picked the winner in <b>{pct(o.model, o.matches)}</b> of {o.matches.toLocaleString('en-US')} matches. Elo alone picked {pct(o.elo, o.matches)}.</p>
      <p className="muted" style={{ fontSize: 13 }}>Each match was predicted using only earlier dates. Ties are not counted.</p>
      <details>
        <summary>By event region</summary>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Region</th><th className="r">Matches</th><th className="r">Model</th><th className="r">Elo alone</th></tr></thead>
          <tbody>{data.regions.map((r) => <tr key={r.region}><td>{r.region}</td><td className="r num">{r.matches}</td><td className="r num">{pct(r.model, r.matches)}</td><td className="r num">{pct(r.elo, r.matches)}</td></tr>)}</tbody>
        </table></div>
      </details>
    </div>
  );
}
