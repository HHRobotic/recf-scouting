import { useEffect, useRef, useState } from 'react';

const W = 560;

/** Dots for every peer on one line, with the viewed team highlighted. Lower-is-better flips the axis note only. */
export function DotStrip({ values, mine, label }: { values: number[]; mine: number | null; label: string }) {
  if (!values.length) return null;
  const min = Math.min(...values, mine ?? Infinity), max = Math.max(...values, mine ?? -Infinity);
  const span = max - min || 1;
  const x = (v: number) => 8 + ((v - min) / span) * (W - 16);
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} 30`} role="img" aria-label={`${label} across peers`}>
      <line className="ax" x1="8" x2={W - 8} y1="15" y2="15" />
      {values.map((v, i) => <circle key={i} cx={x(v)} cy={15} r={3} fill="var(--text-muted)" opacity="0.35" />)}
      {mine != null && <circle cx={x(mine)} cy={15} r={6} fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />}
    </svg>
  );
}

export function Histogram({ values, bins = 24, mark, label }: { values: number[]; bins?: number; mark?: number | null; label: string }) {
  if (!values.length) return null;
  const min = 0, max = Math.max(...values) + 1;
  const bw = (max - min) / bins;
  const counts = Array.from({ length: bins }, () => 0);
  values.forEach((v) => { counts[Math.min(bins - 1, Math.floor((v - min) / bw))]++; });
  const top = Math.max(...counts);
  const H = 130, pad = 22;
  const bar = (W - 20) / bins;
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H + pad}`} role="img" aria-label={label}>
      {counts.map((c, i) => <rect key={i} x={10 + i * bar + 1} width={bar - 2} y={H - (c / top) * (H - 8)} height={(c / top) * (H - 8)} rx="2" fill="var(--text-muted)" opacity="0.55"><title>{`${Math.round(min + i * bw)} to ${Math.round(min + (i + 1) * bw)}: ${c} teams`}</title></rect>)}
      <line className="ax" x1="10" x2={W - 10} y1={H} y2={H} />
      {[0, 0.5, 1].map((f) => <text key={f} x={10 + f * (W - 20)} y={H + 15} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>{Math.round(min + f * (max - min))}</text>)}
      {mark != null && <line x1={10 + ((mark - min) / (max - min)) * (W - 20)} x2={10 + ((mark - min) / (max - min)) * (W - 20)} y1="0" y2={H} stroke="var(--accent)" strokeWidth="2" />}
    </svg>
  );
}

export function Scatter({ pts }: { pts: { team: string; x: number; y: number }[] }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!pts.length) return null;
  const mx = Math.max(...pts.map((p) => p.x), 1), my = Math.max(...pts.map((p) => p.y), 1);
  const H = 260, L = 34, B = 24;
  const px = (v: number) => L + (v / mx) * (W - L - 10), py = (v: number) => H - B - (v / my) * (H - B - 10);
  const h = pts.find((p) => p.team === hover);
  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Coding versus driving scores">
      <line className="ax" x1={L} x2={W - 10} y1={H - B} y2={H - B} /><line className="ax" x1={L} x2={L} y1="10" y2={H - B} />
      <line className="gridline" x1={px(mx / 2)} x2={px(mx / 2)} y1="10" y2={H - B} /><line className="gridline" x1={L} x2={W - 10} y1={py(my / 2)} y2={py(my / 2)} />
      <text x={L + 6} y="22">Strong driver</text><text x={W - 12} y="22" textAnchor="end">Both</text><text x={L + 6} y={H - B - 8}>Developing</text><text x={W - 12} y={H - B - 8} textAnchor="end">Strong coder</text>
      <text x={(L + W) / 2} y={H - 4} textAnchor="middle">Coding</text><text x="10" y={H / 2} transform={`rotate(-90 10 ${H / 2})`} textAnchor="middle">Driving</text>
      {pts.map((p) => <circle key={p.team} cx={px(p.x)} cy={py(p.y)} r={hover === p.team ? 5 : 2.6} fill="var(--text-muted)" opacity={hover === p.team ? 1 : 0.5} onMouseEnter={() => setHover(p.team)} onMouseLeave={() => setHover(null)} />)}
      {h && <g><rect x={Math.min(px(h.x) + 8, W - 130)} y={Math.max(py(h.y) - 30, 4)} width="120" height="22" rx="5" fill="var(--surface-2)" stroke="var(--border)" /><text x={Math.min(px(h.x) + 14, W - 124)} y={Math.max(py(h.y) - 15, 19)} style={{ fill: 'var(--text)' }}>{h.team} {h.x}/{h.y}</text></g>}
    </svg>
  );
}

export interface Series { key: string; label: string; color: string; pts: { x: number; y: number }[] }

/** Wrap a label into at most maxLines lines of maxChars. Only cut (with an ellipsis) when it truly cannot fit. */
function wrapLabel(text: string, maxChars: number, maxLines: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!cur) cur = word;
    else if ((cur + ' ' + word).length <= maxChars) cur += ' ' + word;
    else { out.push(cur); cur = word; }
  }
  if (cur) out.push(cur);
  const lines = out.flatMap((l) => (l.length > maxChars ? l.match(new RegExp(`.{1,${maxChars}}`, 'g')) ?? [l] : [l]));
  if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); keep[maxLines - 1] = keep[maxLines - 1].slice(0, Math.max(1, maxChars - 1)) + '\u2026'; return keep; }
  return lines;
}

/** Line chart that measures its container, so text stays a readable size and labels use the space they have. */
export function LineChart({ series, xLabels, yLabel }: { series: Series[]; xLabels: string[]; yLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(W);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const upd = () => setW(Math.max(280, Math.round(el.clientWidth)));
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const all = series.flatMap((s) => s.pts);
  if (!all.length) return null;
  const ys = all.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const n = Math.max(xLabels.length - 1, 1), L = 44, R = 14;
  const px = (i: number) => L + (i / n) * (w - L - R);
  // Show a label where there is room (about 90px each), never the same text twice in a row.
  const step = Math.max(1, Math.ceil(xLabels.length / Math.max(2, Math.floor((w - L) / 90))));
  let prev = '';
  const shown = xLabels.map((l, i) => { const ok = (i % step === 0 || i === xLabels.length - 1 && step === 1) && l !== prev; if (ok) prev = l; return ok; });
  const count = shown.filter(Boolean).length;
  // Each label may use the width between neighbours; the first and last sit against the edges and grow inward.
  const slot = count > 1 ? (w - L - R) / (count - 1) : w - L - R;
  const maxChars = Math.max(8, Math.floor(slot / 6.4));
  const wrapped = xLabels.map((l, i) => (shown[i] ? wrapLabel(l, maxChars, 3) : []));
  const lineCount = Math.max(1, ...wrapped.map((x) => x.length));
  const B = 16 + lineCount * 13, H = 190 + lineCount * 13;
  const py = (v: number) => 10 + (1 - (v - lo) / span) * (H - B - 20);
  const anchor = (i: number) => (i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle');
  return (
    <div ref={box} style={{ width: '100%' }}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={yLabel} style={{ display: 'block', overflow: 'visible' }} className="chart-svg-fixed">
        {[0, 0.5, 1].map((f) => <g key={f}><line className="gridline" x1={L} x2={w - 8} y1={py(lo + f * span)} y2={py(lo + f * span)} /><text x={L - 6} y={py(lo + f * span) + 4} textAnchor="end">{Math.round(lo + f * span)}</text></g>)}
        {wrapped.map((lines, i) => lines.length > 0 && (
          <text key={i} x={i === 0 ? L : px(i)} y={H - B + 14} textAnchor={anchor(i)}>
            {lines.map((ln, k) => <tspan key={k} x={i === 0 ? L : px(i)} dy={k === 0 ? 0 : 12}>{ln}</tspan>)}
            <title>{xLabels[i]}</title>
          </text>
        ))}
        {series.map((s) => (
          <g key={s.key}>
            <polyline fill="none" stroke={s.color} strokeWidth="2" points={s.pts.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')} />
            {s.pts.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r={s.pts.length > 40 ? 2 : 3.2} fill={s.color}><title>{`${xLabels[p.x] ?? ''}${xLabels[p.x] ? ', ' : ''}${s.label}${s.label ? ': ' : ''}${Math.round(p.y * 10) / 10}`}</title></circle>)}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Four-part grouped bars for Compare. */
export function GroupedBars({ groups, labels }: { groups: { name: string; vals: (number | null)[] }[]; labels: string[] }) {
  const H = 170, L = 26;
  const gw = (W - L) / labels.length;
  const bw = Math.min(26, (gw - 16) / groups.length);
  const shades = ['var(--accent)', 'var(--text)', 'var(--text-muted)', 'var(--secondary)'];
  return (
    <>
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label="Team Rating parts by team">
        {[0, 50, 100].map((v) => <g key={v}><line className="gridline" x1={L} x2={W} y1={H - (v / 100) * (H - 6)} y2={H - (v / 100) * (H - 6)} /><text x={L - 4} y={H - (v / 100) * (H - 6) + 4} textAnchor="end">{v}</text></g>)}
        {labels.map((l, i) => <text key={l} x={L + i * gw + gw / 2} y={H + 16} textAnchor="middle">{l}</text>)}
        {groups.map((g, gi) => g.vals.map((v, i) => v != null && <rect key={`${gi}-${i}`} x={L + i * gw + gw / 2 - (groups.length * bw) / 2 + gi * bw + 1} width={bw - 2} y={H - (v / 100) * (H - 6)} height={(v / 100) * (H - 6)} rx="2" fill={shades[gi % 4]} opacity="0.85"><title>{`${g.name} ${labels[i]}: ${v}`}</title></rect>))}
      </svg>
      <div className="legend">{groups.map((g, i) => <span key={g.name}><i style={{ background: shades[i % 4] }} />{g.name}</span>)}</div>
    </>
  );
}
