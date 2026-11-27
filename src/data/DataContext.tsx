import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MANIFEST_POLL_MS } from '../config/constants';
import { buildCore, type Core } from './derive';
import { checkStamp, clearCaches, loadCore } from './load';
import type { Meta } from './types';

interface Ctx {
  status: 'loading' | 'ready' | 'error';
  core: Core | null;
  meta: Meta | null;
  error: string | null;
  newData: boolean;
  retry: () => void;
  refresh: () => void;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useData = () => useContext(C);
/** For pages that only render once data is ready. */
export const useCore = () => useContext(C).core as Core;

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: Ctx['status']; core: Core | null; meta: Meta | null; error: string | null }>({ status: 'loading', core: null, meta: null, error: null });
  const [newData, setNewData] = useState(false);
  const stamp = useRef<string | null>(null);

  const load = useCallback(() => {
    setState((s) => ({ ...s, status: s.core ? 'ready' : 'loading', error: null }));
    clearCaches();
    loadCore()
      .then((d) => {
        stamp.current = d.meta.generatedAt;
        setNewData(false);
        setState({ status: 'ready', core: buildCore(d.teams, d.solo), meta: d.meta, error: null });
      })
      .catch((e) => setState((s) => ({ ...s, status: s.core ? 'ready' : 'error', error: String(e?.message ?? e) })));
  }, []);
  useEffect(load, [load]);

  // Poll for a newer build. Never reloads mid-session; only shows a notice.
  useEffect(() => {
    const id = setInterval(async () => {
      const s = await checkStamp();
      if (s && stamp.current && Date.parse(s) > Date.parse(stamp.current)) setNewData(true);
    }, MANIFEST_POLL_MS);
    return () => clearInterval(id);
  }, []);

  const value = useMemo(() => ({ ...state, newData, retry: load, refresh: load }), [state, newData, load]);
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
