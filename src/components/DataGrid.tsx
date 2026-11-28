import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface GridCol<T> {
  key: string;
  header: ReactNode;
  /** Smallest width this column may shrink to. */
  minWidth: number;
  /** Fixed columns keep exactly minWidth (grade, win%, counts). Every other column shares the leftover space equally. */
  fixed?: boolean;
  align?: 'right';
  sticky?: boolean;
  sortable?: boolean;
  tip?: ReactNode;
  render: (row: T, index: number) => ReactNode;
}
interface Props<T> {
  cols: GridCol<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  density: 'compact' | 'comfy';
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (r: T) => void;
  selected?: Set<string>;
  label: string;
}

const CHUNK = 200;

/**
 * A table that grows with the page: no scroll box of its own, so it has no scrollbar.
 * Columns share the width equally (small ones fit their content), and headers and cells wrap instead of cutting text.
 * Rows are added 200 at a time as you scroll, which keeps a long list fast. Only when the window is narrower
 * than the columns can fit (a phone) does it fall back to sideways scrolling.
 */
export function DataGrid<T>({ cols, rows, rowKey, density, sortKey, sortDir, onSort, onRowClick, selected, label }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(CHUNK);
  const [scrolls, setScrolls] = useState(false);
  const minTotal = cols.reduce((a, c) => a + c.minWidth, 0);

  useEffect(() => { setLimit(CHUNK); }, [rows]);
  useEffect(() => {
    const el = box.current!;
    const upd = () => setScrolls(el.clientWidth < minTotal - 1);
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [minTotal]);
  useEffect(() => {
    const el = end.current;
    if (!el || limit >= rows.length) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setLimit((l) => Math.min(rows.length, l + CHUNK)); }, { rootMargin: '1200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, rows.length]);

  const template = cols.map((c) => (c.fixed ? `${c.minWidth}px` : `minmax(${c.minWidth}px, 1fr)`)).join(' ');
  const lefts: number[] = []; { let x = 0; for (const c of cols) { lefts.push(x); x += c.minWidth; } }
  const stick = (i: number) => (scrolls && cols[i].sticky ? { left: lefts[i] } : undefined);
  const stickCls = (i: number) => (scrolls && cols[i].sticky ? 'sticky-c' : '');

  return (
    <div className={`gt ${density} ${scrolls ? 'scrolls' : ''}`} ref={box} role="table" aria-label={label} aria-rowcount={rows.length + 1}>
      <div className="gt-inner" style={scrolls ? { minWidth: minTotal } : undefined}>
        <div className="gt-head" role="row" style={{ gridTemplateColumns: template }}>
          {cols.map((c, i) => (
            <div key={c.key} role="columnheader" className={`gt-h ${c.align ?? ''} ${stickCls(i)}`} style={stick(i)}
              aria-sort={sortKey === c.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.sortable && onSort ? (
                <button type="button" onClick={() => onSort(c.key)}>{c.header}{sortKey === c.key && <span className="arrow" aria-hidden="true">{sortDir === 'asc' ? '\u25B2' : '\u25BC'}</span>}</button>
              ) : <span>{c.header}</span>}
              {c.tip}
            </div>
          ))}
        </div>
        {rows.slice(0, limit).map((r, i) => {
          const id = rowKey(r);
          return (
            <div key={id} role="row" aria-rowindex={i + 2} tabIndex={onRowClick ? 0 : undefined}
              className={`gt-row ${onRowClick ? 'click' : ''} ${selected?.has(id) ? 'sel' : ''}`} style={{ gridTemplateColumns: template }}
              onClick={() => onRowClick?.(r)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick?.(r); }}>
              {cols.map((c, ci) => <div key={c.key} role="cell" className={`gt-cell ${c.align ?? ''} ${stickCls(ci)}`} style={stick(ci)}>{c.render(r, i)}</div>)}
            </div>
          );
        })}
        {limit < rows.length && <div ref={end} className="gt-more muted">Loading more teams</div>}
      </div>
    </div>
  );
}
