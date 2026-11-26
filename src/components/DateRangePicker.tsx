import { useMemo, useRef, useState } from 'react';
import { useClickOutside } from '../lib/hooks';
import { Icon } from './ui';

export interface Range { start: string; end: string } // yyyy-mm-dd
const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (k: string) => { const [, m, d] = k.split('-').map(Number); return `${MON[m - 1]} ${d}`; };

export function rangeLabel(r: Range | null) {
  if (!r) return 'Date';
  return r.start === r.end ? `Date: ${label(r.start)}` : `Date: ${label(r.start)} \u2013 ${label(r.end)}`;
}

export function DateRangePicker({ value, onChange, eventDays }: { value: Range | null; onChange: (r: Range | null) => void; eventDays: Set<string> }) {
  const [open, setOpen] = useState(false);
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [draft, setDraft] = useState<{ a: string | null; b: string | null }>({ a: value?.start ?? null, b: value?.end ?? null });
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  const today = key(now.getFullYear(), now.getMonth(), now.getDate());

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1).getDay();
    const dim = new Date(view.y, view.m + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => key(view.y, view.m, i + 1))] as (string | null)[];
  }, [view]);

  const click = (k: string) => {
    if (!draft.a || draft.b) setDraft({ a: k, b: null });
    else setDraft(k < draft.a ? { a: k, b: draft.a } : { a: draft.a, b: k });
  };
  const lo = draft.a && draft.b ? draft.a : draft.a, hi = draft.b ?? draft.a;
  const step = (d: number) => setView((v) => { const dt = new Date(v.y, v.m + d, 1); return { y: dt.getFullYear(), m: dt.getMonth() }; });

  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className={`btn ${value ? 'primary' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="cal" size={15} /> {rangeLabel(value)}</button>
      {open && (
        <div className="pop cal" role="dialog" aria-label="Choose a date range">
          <div className="cal-head">
            <button className="icon-btn" aria-label="Previous month" onClick={() => step(-1)}><Icon name="chevL" size={16} /></button>
            <span>{MON[view.m]} {view.y}</span>
            <button className="icon-btn" aria-label="Next month" onClick={() => step(1)}><Icon name="chevR" size={16} /></button>
          </div>
          <div className="cal-grid">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="dow">{d}</div>)}
            {cells.map((k, i) => k == null ? <div key={i} /> : (
              <button key={k} type="button" aria-label={k} aria-pressed={k === lo || k === hi}
                className={`cal-day ${lo && hi && k > lo && k < hi ? 'in' : ''} ${k === lo || k === hi ? 'end' : ''} ${k === today ? 'today' : ''} ${eventDays.has(k) ? 'has' : ''}`}
                onClick={() => click(k)}><span>{Number(k.slice(8))}</span></button>
            ))}
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="btn sm ghost" onClick={() => { setDraft({ a: null, b: null }); onChange(null); setOpen(false); }}>Clear</button>
            <button className="btn sm primary" onClick={() => { onChange(draft.a ? { start: draft.a, end: draft.b ?? draft.a } : null); setOpen(false); }}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
