import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SITE_WORD_A, SITE_WORD_B, STALE_AFTER_HOURS } from '../config/constants';
import { COPY } from '../config/copy';
import { FEATURES } from '../config/features';
import { NAV, type NavItem } from '../config/nav';
import { useData } from '../data/DataContext';
import { fmtDateTime, timeAgo } from '../lib/format';
import { useClickOutside } from '../lib/hooks';
import { themeStore, watchStore, type ThemeChoice } from '../lib/store';
import { CommandPalette } from './CommandPalette';
import { Icon, Tip } from './ui';

const navItems = () => NAV.filter((n) => !n.feature || FEATURES[n.feature]);
const isActive = (n: NavItem, path: string) => n.match.some((m) => (m.endsWith('/') ? path.startsWith(m) : path === m || path.startsWith(m + '/')));

export function Wordmark() {
  return (
    <Link to="/ratings" className="wordmark" aria-label={`${SITE_WORD_A} ${SITE_WORD_B} home`}>
      <svg width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="16" cy="16" r="8" /><path d="M16 3v6M16 23v6M3 16h6M23 16h6" /></svg>
      <span><span className="a">{SITE_WORD_A}</span> <span className="b">{SITE_WORD_B}</span></span>
    </Link>
  );
}

function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  const t = themeStore.useValue();
  const opts: { v: ThemeChoice; l: string }[] = [{ v: 'system', l: 'System' }, { v: 'night', l: 'Night' }, { v: 'paper', l: 'Paper' }];
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="icon-btn" aria-label="Theme" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name={document.documentElement.dataset.theme === 'paper' ? 'sun' : 'moon'} /></button>
      {open && (
        <div className="pop right" role="menu" style={{ minWidth: 140 }}>
          {opts.map((o) => <button key={o.v} role="menuitemradio" aria-checked={t === o.v} className={`pop-item ${t === o.v ? 'sel' : ''}`} onClick={() => { themeStore.set(o.v); setOpen(false); }}>{o.l}</button>)}
        </div>
      )}
    </div>
  );
}

export function FreshnessBadge() {
  const { meta } = useData();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(id); }, []);
  if (!meta?.generatedAt) return null; // never invent a time
  const stale = meta.freshness === 'built' && Date.now() - Date.parse(meta.generatedAt) > STALE_AFTER_HOURS * 3_600_000;
  return (
    <Tip prefer="top" text={(meta.degraded ? COPY.freshnessDegraded + ' ' : '') + (meta.freshness === 'built' ? COPY.freshnessHover(fmtDateTime(meta.generatedAt)) : COPY.freshnessChangedHover(fmtDateTime(meta.generatedAt)))}>
      <span className={`fresh ${stale || meta.degraded ? 'stale' : ''}`}><span className="dot" />{meta.freshness === 'built' ? COPY.freshnessUpdated(timeAgo(meta.generatedAt)) : COPY.freshnessChanged(timeAgo(meta.generatedAt))}</span>
    </Tip>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation();
  const { newData, refresh } = useData();
  const watch = watchStore.useValue();
  const [pal, setPal] = useState(false);
  const theme = themeStore.useValue();

  // Apply the theme, and follow the device when set to System.
  useEffect(() => {
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper') : theme; };
    apply();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    if (!FEATURES.commandPalette) return;
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal((p) => !p); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);

  const items = navItems();
  return (
    <div className="app">
      <header className="header">
        <div className="header-in">
          <Wordmark />
          <nav className="tabs-nav" aria-label="Main">
            {items.map((n) => <Link key={n.key} to={n.path} aria-current={isActive(n, loc.pathname) ? 'page' : undefined}>{n.label}</Link>)}
          </nav>
          <span className="spacer" />
          {FEATURES.commandPalette && <button className="search-btn" onClick={() => setPal(true)} aria-label="Search"><Icon name="search" size={16} /><span className="lbl">Search</span><kbd>Ctrl K</kbd></button>}
          {FEATURES.watchlist && (
            <Tip text={COPY.watchlistTip}><Link to="/watchlist" className="watch-btn"><Icon name="star" size={15} /> Watchlist {'\u00B7'} {watch.length}</Link></Tip>
          )}
          <ThemeMenu />
        </div>
      </header>
      <main className="main">
        {newData && <div className="notice" role="status">{COPY.freshnessNew.replace(', refresh', '')} <button className="btn sm primary" onClick={refresh}>Refresh</button></div>}
        {children}
      </main>
      <footer className="footer">
        <div className="footer-in">
          <span>{COPY.disclaimer}</span>
          <Link to="/about">About and method</Link>
          <span>{COPY.dataSource}</span>
          <FreshnessBadge />
        </div>
      </footer>
      <nav className="bottom-nav" aria-label="Main">
        {items.map((n) => <Link key={n.key} to={n.path} aria-current={isActive(n, loc.pathname) ? 'page' : undefined}><Icon name={n.icon} />{n.label}</Link>)}
      </nav>
      {FEATURES.commandPalette && <CommandPalette open={pal} onClose={() => setPal(false)} />}
    </div>
  );
}
