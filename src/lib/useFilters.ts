import { useEffect, useState } from 'react';
import { useDebounced, useParams2 } from './hooks';
import { prefsStore } from './store';

/** Region, grade, and search state. URL wins over saved values; region and grade are remembered. */
export function useFilters(validRegions: Set<string>) {
  const { get, set } = useParams2();
  const prefs = prefsStore.useValue();
  const rawRegion = get('region') ?? prefs.region;
  const region = validRegions.has(rawRegion) ? rawRegion : '';
  const grade = get('grade') ?? prefs.grade;
  const urlQ = get('q') ?? '';
  const [q, setQ] = useState(urlQ);
  const dq = useDebounced(q, 150);

  useEffect(() => { if (dq !== urlQ) set({ q: dq || null }); /* eslint-disable-next-line */ }, [dq]);
  // Make the address bar match the view, so the link can be shared.
  useEffect(() => {
    const p: Record<string, string | null> = {};
    if (!get('region') && prefs.region) p.region = prefs.region;
    if (!get('grade') && prefs.grade) p.grade = prefs.grade;
    if (Object.keys(p).length) set(p);
    // eslint-disable-next-line
  }, []);

  return {
    region, grade, q, qLive: dq, get, set,
    setRegion: (v: string) => { prefsStore.set((p) => ({ ...p, region: v })); set({ region: v || null }); },
    setGrade: (v: string) => { prefsStore.set((p) => ({ ...p, grade: v })); set({ grade: v || null }); },
    setQ,
    reset: (extra: Record<string, null> = {}) => { prefsStore.set((p) => ({ ...p, region: '', grade: '' })); setQ(''); set({ region: null, grade: null, q: null, ...extra }); },
  };
}
