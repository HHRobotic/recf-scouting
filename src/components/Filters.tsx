import { useRef, useState } from 'react';
import { COPY } from '../config/copy';
import { useClickOutside } from '../lib/hooks';
import { nf } from '../lib/format';
import { Icon, Segmented } from './ui';

export function SearchInput({ value, onChange, placeholder = 'Team number or name', label = 'Search teams' }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  return (
    <div className="search-field">
      <Icon name="search" size={16} />
      <input className="input" type="search" value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function RegionSelect({ value, regions, onChange }: { value: string; regions: { name: string; count: number }[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  const list = regions.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
  const total = regions.reduce((a, r) => a + r.count, 0);
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(''); };
  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className="btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Region: {value || 'All'} <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="pop">
          <input className="input" style={{ width: '100%' }} autoFocus placeholder="Find a region" aria-label="Find a region" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="pop-list" role="listbox" aria-label="Regions">
            {!q && <button role="option" aria-selected={!value} className={`pop-item ${!value ? 'sel' : ''}`} onClick={() => pick('')}><span>All regions</span><span className="muted">{nf(total)}</span></button>}
            {list.map((r) => <button key={r.name} role="option" aria-selected={value === r.name} className={`pop-item ${value === r.name ? 'sel' : ''}`} onClick={() => pick(r.name)}><span>{r.name}</span><span className="muted">{nf(r.count)}</span></button>)}
            {!list.length && <div className="muted" style={{ padding: 8 }}>No regions found.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export const GRADE_OPTS = [{ value: '', label: 'All' }, { value: 'hs', label: 'HS' }, { value: 'ms', label: 'MS' }];
export const gradeName = (g: string) => (g === 'hs' ? 'High School' : g === 'ms' ? 'Middle School' : '');

interface FBProps {
  regions: { name: string; count: number }[];
  region: string; onRegion: (v: string) => void;
  grade: string; onGrade: (v: string) => void;
  showGrade: boolean;
  q: string; onQ: (v: string) => void;
  onReset: () => void;
  /** The page draws its own Reset button (so it can sit in a fixed spot). */
  hideReset?: boolean;
  children?: React.ReactNode;
}
export function FilterBar({ regions, region, onRegion, grade, onGrade, showGrade, q, onQ, onReset, hideReset, children }: FBProps) {
  return (
    <div className="filters" role="search">
      <RegionSelect value={region} regions={regions} onChange={onRegion} />
      {showGrade && <Segmented label="Grade" value={grade} options={GRADE_OPTS} onChange={onGrade} />}
      <SearchInput value={q} onChange={onQ} />
      {children}
      {!hideReset && <button type="button" className="btn ghost" onClick={onReset}>Reset filters</button>}
    </div>
  );
}
export const EmptyTeamsText = COPY.emptyTeams;
