import { useId, useRef, useState } from 'react';
import { searchTeams, normCode, type Core } from '../data/derive';
import type { Team } from '../data/types';
import { useClickOutside } from '../lib/hooks';
import { ValueBadge } from './team';

/** Type a team number, get suggestions. No list of every team. */
export function TeamInput({ core, value, onChange, label, placeholder = 'Team number, for example 1412J', info }: {
  core: Core; value: string; onChange: (v: string) => void; label: string; placeholder?: string;
  info?: (t: Team | null, typed: string) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useClickOutside(ref, () => setOpen(false), open);
  const found = core.byCode.get(normCode(value)) ?? null;
  const sugg = open && value && !found ? searchTeams(core, value, 6) : [];
  return (
    <div className="ac" ref={ref}>
      <input className="input" style={{ width: '100%' }} value={value} placeholder={placeholder} aria-label={label} role="combobox" aria-expanded={sugg.length > 0} aria-controls={id} autoComplete="off" spellCheck={false}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setIdx(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, sugg.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter' && sugg[idx]) { e.preventDefault(); onChange(sugg[idx].team); setOpen(false); }
        }} />
      {sugg.length > 0 && (
        <div className="pop" id={id} role="listbox">
          {sugg.map((t, i) => (
            <button key={t.team} role="option" aria-selected={i === idx} className="pop-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(t.team); setOpen(false); }}>
              <span><b className="mono">{t.team}</b> <span className="muted">{t.name}</span></span><ValueBadge value={t.value} tip={false} />
            </button>
          ))}
        </div>
      )}
      {info?.(found, value)}
    </div>
  );
}
