import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NAV } from '../config/nav';
import { FEATURES } from '../config/features';
import { searchTeams } from '../data/derive';
import { useData } from '../data/DataContext';
import { loadEvents } from '../data/load';
import type { EventInfo } from '../data/types';
import { pushRecent } from '../lib/store';
import { RECENT_MAX } from '../config/constants';
import { ValueBadge } from './team';

type Item = { key: string; group: string; label: React.ReactNode; go: () => void };

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { core } = useData();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const [events, setEvents] = useState<EventInfo[]>([]);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => inp.current?.focus(), 0); if (FEATURES.events) loadEvents().then((e) => setEvents(e ?? [])).catch(() => {}); } }, [open]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const s = q.trim().toLowerCase();
    const go = (p: string) => () => { nav(p); onClose(); };
    if (core && s) searchTeams(core, q, 6).forEach((t) => out.push({ key: 't' + t.team, group: 'Teams', go: () => { pushRecent(t.team, RECENT_MAX); nav(`/team/${encodeURIComponent(t.team)}`, { state: { from: location.pathname + location.search, label: null } }); onClose(); }, label: <><b className="mono">{t.team}</b><span className="muted" style={{ flex: 1 }}> {t.name}</span><ValueBadge value={t.value} tip={false} /></> }));
    const pages = [...NAV.filter((n) => !n.feature || FEATURES[n.feature]).map((n) => ({ p: n.path, l: n.label })), ...(FEATURES.watchlist ? [{ p: '/watchlist', l: 'Watchlist' }] : []), ...(FEATURES.compare ? [{ p: '/compare', l: 'Compare' }] : []), { p: '/about', l: 'About and method' }];
    pages.filter((p) => !s || p.l.toLowerCase().includes(s)).forEach((p) => out.push({ key: 'p' + p.p, group: 'Pages', go: go(p.p), label: p.l }));
    if (s) events.filter((e) => !e.isTest && e.name.toLowerCase().includes(s)).slice(0, 5).forEach((e) => out.push({ key: 'e' + e.id, group: 'Events', go: go(`/event/${e.id}`), label: e.name }));
    return out;
  }, [q, core, events, nav, onClose]);

  if (!open) return null;
  let last = '';
  return (
    <>
      <div className="scrim" style={{ zIndex: 60 }} onClick={onClose} />
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search">
        <input ref={inp} value={q} placeholder="Jump to a team, event, or page" aria-label="Search" onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, items.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
            else if (e.key === 'Enter') items[i]?.go();
          }} />
        <div className="palette-list" role="listbox">
          {items.map((it, k) => {
            const head = it.group !== last ? <div className="group" key={'g' + it.group}>{it.group}</div> : null;
            last = it.group;
            return <div key={it.key}>{head}<button role="option" aria-selected={k === i} className="pal-item" onMouseEnter={() => setI(k)} onClick={it.go}>{it.label}</button></div>;
          })}
          {!items.length && <div className="muted" style={{ padding: 14 }}>Nothing found.</div>}
        </div>
      </div>
    </>
  );
}
