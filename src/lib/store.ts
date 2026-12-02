// Tiny localStorage-backed stores shared across components. Every access is wrapped in try/catch.
import { useSyncExternalStore } from 'react';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch { return fallback; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode or full */ }
}

export function createStore<T>(key: string, fallback: T) {
  let value = read(key, fallback);
  const subs = new Set<() => void>();
  const set = (next: T | ((p: T) => T)) => {
    value = typeof next === 'function' ? (next as (p: T) => T)(value) : next;
    write(key, value);
    subs.forEach((f) => f());
  };
  const get = () => value;
  const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
  const useValue = () => useSyncExternalStore(subscribe, get, get);
  return { get, set, useValue };
}

export type ThemeChoice = 'system' | 'night' | 'paper';
export const themeStore = createStore<ThemeChoice>('scout.theme', 'system');
export const watchStore = createStore<string[]>('scout.watchlist', []);
export const notesStore = createStore<Record<string, string>>('scout.notes', {});
export const recentStore = createStore<string[]>('scout.recent', []);
export interface Prefs { region: string; grade: string; preset: string; cols: string[] | null; compact: boolean; /** Show win chance and score projections on unplayed matches. On unless false. */ projections?: boolean }
export const prefsStore = createStore<Prefs>('scouting.prefs', { region: '', grade: '', preset: 'basic', cols: null, compact: true });

export const toggleWatch = (code: string) =>
  watchStore.set((l) => (l.includes(code) ? l.filter((c) => c !== code) : [...l, code]));
export const pushRecent = (code: string, max: number) =>
  recentStore.set((l) => [code, ...l.filter((c) => c !== code)].slice(0, max));
