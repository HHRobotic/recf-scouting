import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface GridCol<T> {
  key: string;
  header: ReactNode;
  width: number;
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
  rowHeight: number;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (r: T) => void;
  selected?: Set<string>;
  label: string;
}

/** Fixed-row-height table with windowing. Only the visible rows are in the DOM. */
export function DataGrid<T>({ cols, rows, rowKey, rowHeight, sortKey, sortDir, onSort, onRowClick, selected, label }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [vh, setVh] = useState(600);
  useEffect(() => {
    const el = box.current!;
    const upd = () => setVh(el.clientHeight);
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const total = cols.reduce((a, c) => a + c.width, 0);
  const template = cols.map((c, i) => (i === cols.length - 1 ? `minmax(${c.width}px, 1fr)` : `${c.width}px`)).join(' ');
  const lefts = useMemo(() => { let x = 0; return cols.map((c) => { const l = x; x += c.width; return l; }); }, [cols]);
  const start = Math.max(0, Math.floor(top / rowHeight) - 8);
  const end = Math.min(rows.length, Math.ceil((top + vh) / rowHeight) + 8);
  const stickyStyle = (i: number) => (cols[i].sticky ? { left: lefts[i] } : undefined);

  return (
    <div className="gt" ref={box} onScroll={(e) => setTop(e.currentTarget.scrollTop)} role="table" aria-label={label} aria-rowcount={rows.length + 1}>
      <div className="gt-inner" style={{ minWidth: total }}>
        <div className="gt-head" role="row" style={{ gridTemplateColumns: template }}>
          {cols.map((c, i) => (
            <div key={c.key} role="columnheader" className={`gt-h ${c.align ?? ''} ${c.sticky ? 'sticky-c' : ''}`} style={stickyStyle(i)}
              aria-sort={sortKey === c.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.sortable && onSort ? (
                <button type="button" onClick={() => onSort(c.key)}>{c.header}{sortKey === c.key && <span className="arrow" aria-hidden="true">{sortDir === 'asc' ? '\u25B2' : '\u25BC'}</span>}</button>
              ) : c.header}
              {c.tip}
            </div>
          ))}
        </div>
        <div style={{ height: rows.length * rowHeight, position: 'relative' }}>
          {rows.slice(start, end).map((r, k) => {
            const i = start + k, id = rowKey(r);
            return (
              <div key={id} role="row" aria-rowindex={i + 2} tabIndex={onRowClick ? 0 : undefined}
                className={`gt-row ${onRowClick ? 'click' : ''} ${selected?.has(id) ? 'sel' : ''}`}
                style={{ top: i * rowHeight, height: rowHeight, gridTemplateColumns: template }}
                onClick={() => onRowClick?.(r)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick?.(r); }}>
                {cols.map((c, ci) => <div key={c.key} role="cell" className={`gt-cell ${c.align ?? ''} ${c.sticky ? 'sticky-c' : ''}`} style={stickyStyle(ci)}>{c.render(r, i)}</div>)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
