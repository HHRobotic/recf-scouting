import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { POLL_CSV_MS, POLL_MS } from '../config/constants';
import { buildCore, type Core } from './derive';
import { checkStamp, clearCaches, isJsonMode, loadCore } from './load';
import type { Meta } from './types';

interface Ctx {
  status: 'loading' | 'ready' | 'error';
  core: Core | null;
  meta: Meta | null;
  error: string | null;
  /** Set for a few seconds after new data was swapped in automatically. */
  justUpdated: boolean;
  retry: () => void;
  refresh: () => void;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useData = () => useContext(C);
/** For pages that only render once data is ready. */
export const useCore = () => useContext(C).core as Core;

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: Ctx['status']; core: Core | null; meta: Meta | null; error: string | null }>({ status: 'loading', core: null, meta: null, error: null });
  const [justUpdated, setJustUpdated] = useState(false);
  const busy = useRef(false);
  const stamp = useRef<string | null>(null);

  const load = useCallback(() => {
    setState((s) => ({ ...s, status: s.core ? 'ready' : 'loading', error: null }));
    clearCaches();
    loadCore()
      .then((d) => {
        stamp.current = d.meta.generatedAt;
        setState({ status: 'ready', core: buildCore(d.teams, d.solo), meta: d.meta, error: null });
      })
      .catch((e) => setState((s) => ({ ...s, status: s.core ? 'ready' : 'error', error: String(e?.message ?? e) })));
  }, []);
  useEffect(load, [load]);

  // Look for newer data often while the page is visible, and apply it in place (no banner, no click, no page reload).
  // Starts only once the data source (JSON or CSV) is known, because that decides how often it is polite to ask.
  const source = state.meta?.source;
  useEffect(() => {
    if (!source) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const check = async () => {
      if (document.hidden || busy.current || !stamp.current) return;
      busy.current = true;
      try {
        const s = await checkStamp();
        if (s && Date.parse(s) > Date.parse(stamp.current)) {
          load();
          setJustUpdated(true);
          setTimeout(() => setJustUpdated(false), 6000);
        }
      } finally { busy.current = false; }
    };
    const loop = () => { timer = setTimeout(async () => { await check(); if (!stopped) loop(); }, isJsonMode() ? POLL_MS : POLL_CSV_MS); };
    const wake = () => { if (!document.hidden) check(); };
    loop();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); window.removeEventListener('online', wake); };
  }, [load, source]);

  const value = useMemo(() => ({ ...state, justUpdated, retry: load, refresh: load }), [state, justUpdated, load]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

/** Load an optional resource with loading, missing (null), and error states. */
export function useResource<T>(loader: (() => Promise<T>) | null, deps: unknown[]) {
  const [s, setS] = useState<{ loading: boolean; data: T | null; error: boolean }>({ loading: !!loader, data: null, error: false });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!loader) { setS({ loading: false, data: null, error: false }); return; }
    let live = true;
    setS((p) => ({ ...p, loading: true, error: false }));
    loader().then((d) => live && setS({ loading: false, data: d, error: false })).catch(() => live && setS({ loading: false, data: null, error: true }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { ...s, retry: () => setN((x) => x + 1) };
}
