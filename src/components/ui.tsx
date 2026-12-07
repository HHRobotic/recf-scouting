import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../config/copy';

const P: Record<string, string> = {
  bars: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21v-1a6 6 0 0112 0v1M17 3.5a4 4 0 010 7M22 21v-1a6 6 0 00-4-5.6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  scale: 'M12 3v18M5 7h14M5 7l-3 7a4 4 0 006 0L5 7zM19 7l-3 7a4 4 0 006 0l-3-7z',
  compare: 'M4 5h7v14H4zM13 5h7v14h-7z',
  chart: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z',
  close: 'M5 5l14 14M19 5L5 19',
  chevL: 'M15 5l-7 7 7 7',
  chevR: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  share: 'M4 12v7h16v-7M12 3v12M7 8l5-5 5 5',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
};
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? ''} />
    </svg>
  );
}

/**
 * Tooltip logic shared by Tip and InfoTip. The popup is drawn in a portal on <body> so table headers
 * (which clip and never wrap) cannot affect it. It wraps to a readable width, stays inside the screen,
 * and flips above the trigger when there is no room below (or always above with prefer="top").
 */
function useTip(prefer: 'top' | 'bottom') {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const anchor = useRef<HTMLElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !anchor.current || !pop.current) { setPos(null); return; }
    const a = anchor.current.getBoundingClientRect(), p = pop.current.getBoundingClientRect(), m = 8, gap = 6;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
    const x = clamp(a.left + a.width / 2 - p.width / 2, m, window.innerWidth - p.width - m);
    const below = a.bottom + gap, above = a.top - gap - p.height;
    const fitsBelow = below + p.height <= window.innerHeight - m, fitsAbove = above >= m;
    const y = prefer === 'top' ? (fitsAbove ? above : below) : fitsBelow ? below : fitsAbove ? above : m;
    setPos({ x, y: clamp(y, m, window.innerHeight - p.height - m) });
  }, [open, prefer]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const c = (e: Event) => anchor.current && !anchor.current.contains(e.target as Node) && close();
    document.addEventListener('keydown', k);
    document.addEventListener('pointerdown', c);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { document.removeEventListener('keydown', k); document.removeEventListener('pointerdown', c); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);
  const handlers = {
    onMouseEnter: () => setOpen(true), onMouseLeave: () => setOpen(false),
    onFocus: () => setOpen(true), onBlur: () => setOpen(false),
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); setOpen((o) => !o); },
  };
  const popup = (text: string) =>
    open ? createPortal(
      <span role="tooltip" id={id} ref={pop} className="tip-pop" style={pos ? { left: pos.x, top: pos.y } : { left: 0, top: 0, visibility: 'hidden' }}>{text}</span>,
      document.body,
    ) : null;
  return { anchor, id, open, handlers, popup };
}

/** Wrap any inline content to give it a tooltip. Opens on hover, keyboard focus, or tap. */
export function Tip({ text, children, prefer = 'bottom' }: { text: string; children: ReactNode; prefer?: 'top' | 'bottom' }) {
  const t = useTip(prefer);
  return (
    <>
      <span ref={t.anchor as React.RefObject<HTMLSpanElement>} className="tipped" tabIndex={0} aria-describedby={t.open ? t.id : undefined} {...t.handlers}>{children}</span>
      {t.popup(text)}
    </>
  );
}

/** A small (i) button that shows the same tooltip. */
export function InfoTip({ text, label = 'More information', prefer = 'bottom' }: { text: string; label?: string; prefer?: 'top' | 'bottom' }) {
  const t = useTip(prefer);
  return (
    <>
      <button ref={t.anchor as React.RefObject<HTMLButtonElement>} type="button" className="info" aria-label={label} aria-describedby={t.open ? t.id : undefined} {...t.handlers}>i</button>
      {t.popup(text)}
    </>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%', n = 1 }: { h?: number; w?: number | string; n?: number }) {
  return <>{Array.from({ length: n }, (_, i) => <div key={i} className="skel" style={{ height: h, width: w, marginBottom: 8 }} />)}</>;
}
export const TableSkeleton = () => <div className="card" aria-busy="true" aria-label="Loading"><Skeleton h={28} n={10} /></div>;

export function EmptyState({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty">{title && <div className="t">{title}</div>}{children}{action}</div>;
}
export function ErrorState({ onRetry, detail }: { onRetry: () => void; detail?: string | null }) {
  return (
    <EmptyState title={COPY.errorTitle} action={<button className="btn primary" onClick={onRetry}>Retry</button>}>
      <span>{COPY.errorHint}</span>
      {detail && <span className="muted mono" style={{ fontSize: 12 }}>{detail}</span>}
    </EmptyState>
  );
}

/** Table header cell used by every plain table. Same rule everywhere: text columns left, number columns right, and the arrow and info icon hang off the far side. */
export function Th({ children, right, info, sort }: { children: string; right?: boolean; info?: string; sort?: { active: boolean; dir: 'asc' | 'desc'; onClick: () => void } }) {
  const words = children.split(/\s+/).filter(Boolean);
  const edge = right ? words.shift() ?? '' : words.pop() ?? '';
  const press = sort ? { role: 'button' as const, tabIndex: 0, onClick: sort.onClick, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort.onClick(); } } } : {};
  const arrow = sort?.active ? <span className="arrow" aria-hidden="true">{sort.dir === 'asc' ? '\u25B2' : '\u25BC'}</span> : null;
  const tip = info ? <InfoTip text={info} label={`About ${children}`} /> : null;
  const unit = right ? <span className="tail">{tip}{arrow}{edge}</span> : <span className="tail">{edge}{arrow}{tip}</span>;
  return (
    <th className={right ? 'r' : ''} aria-sort={sort?.active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <span className={`hd ${sort ? 'sortable' : ''}`} {...press}>
        {right ? <>{unit}{words.length > 0 && <> {words.join(' ')}</>}</> : <>{words.length > 0 && <>{words.join(' ')} </>}{unit}</>}
      </span>
    </th>
  );
}

export function Accordion({ title, children, defaultOpen = false, right }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  return (
    <details className="acc" open={defaultOpen}>
      <summary><span>{title}</span>{right}</summary>
      <div className="acc-body">{children}</div>
    </details>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (k: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}>{t.label}</button>)}
    </div>
  );
}
