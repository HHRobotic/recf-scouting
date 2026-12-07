import { useEffect, useMemo, useState } from 'react';
import { useData, useResource } from './DataContext';
import { loadEvent, loadEvents } from './load';
import type { EventDetail, EventInfo } from './types';

const CONCURRENCY = 6;

/**
 * Loads the event files the Stats page needs, a few at a time, reporting progress so the page can fill in as they arrive.
 * With regions chosen it loads only their events. With none chosen it loads nothing until `allowAll` is set,
 * because that means every event file.
 */
export function useStatsFiles(regions: string[], allowAll: boolean) {
  const { meta } = useData();
  const list = useResource(loadEvents, [meta?.version]);
  const events: EventInfo[] = list.data ?? [];
  const pool = useMemo(() => events.filter((e) => !e.isTest && e.matches > 0 && (!regions.length || (e.region != null && regions.includes(e.region)))), [events, regions.join('|')]);
  const wanted = !regions.length && !allowAll ? [] : pool;
  const key = wanted.map((e) => e.id).join(',') + '|' + (meta?.version ?? '');
  const [state, setState] = useState<{ key: string; files: EventDetail[]; done: number }>({ key: '', files: [], done: 0 });

  useEffect(() => {
    let live = true;
    const ids = wanted.map((e) => e.id);
    setState({ key, files: [], done: 0 });
    if (!ids.length) return;
    let next = 0, done = 0;
    const got: EventDetail[] = [];
    const flush = () => live && setState({ key, files: [...got], done });
    const worker = async () => {
      while (live && next < ids.length) {
        const id = ids[next++];
        try { const f = await loadEvent(id); if (f) got.push(f); } catch { /* skip an event that fails to load */ }
        done++;
        if (done % CONCURRENCY === 0 || done === ids.length) flush();
      }
    };
    Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker)).then(flush);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = state.key === key;
  return { listLoading: list.loading && !list.data, missing: !list.loading && !list.data, events, pool, total: wanted.length, done: ready ? state.done : 0, files: ready ? state.files : [] };
}
