import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useMedia(q: string) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    f();
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return m;
}
export const useIsMobile = () => useMedia('(max-width: 760px)');

/** Read and write several URL query params at once. Empty values remove the param. */
export function useParams2() {
  const [sp, setSp] = useSearchParams();
  const get = (k: string) => sp.get(k);
  const set = useCallback(
    (patch: Record<string, string | null | undefined>) =>
      setSp((prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) v == null || v === '' ? n.delete(k) : n.set(k, v);
        return n;
      }, { replace: true }),
    [setSp],
  );
  return { sp, get, set };
}

export function useDebounced<T>(v: T, ms = 120) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export function useTitle(t: string) {
  useEffect(() => { document.title = t; const og = document.querySelector('meta[property="og:title"]'); og?.setAttribute('content', t); }, [t]);
}

export function useClickOutside(ref: React.RefObject<HTMLElement>, on: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) on(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') on(); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [ref, on, active]);
}
