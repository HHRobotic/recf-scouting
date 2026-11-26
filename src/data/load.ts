// Fetching and caching. JSON from the backend first, bundled CSV as the fallback.
import Papa from 'papaparse';
import { CSV_BASE, DATA_API_PATH, DATA_BASE } from '../config/constants';
import { toEvent, toEventDetail, toSolo, toTeam, toTeamDetail } from './adapters';
import type { EventDetail, EventInfo, Meta, SoloRow, Team, TeamDetail } from './types';

export class MissingError extends Error {}

/** Returns parsed JSON, or null when the file does not exist (404, or an SPA fallback page). Throws on real failures. */
async function fetchJson(url: string): Promise<any | null> {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  if (text.trimStart().startsWith('<')) return null; // hosting fallback served index.html
  return JSON.parse(text);
}

async function fetchCsv(file: string): Promise<{ rows: Record<string, string>[]; lastModified: string | null } | null> {
  const res = await fetch(`${CSV_BASE}/${file}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${file}`);
  const text = await res.text();
  if (text.trimStart().startsWith('<')) return null;
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.replace(/^\uFEFF/, '').trim(),
  });
  const lm = res.headers.get('last-modified');
  return { rows: parsed.data, lastModified: lm ? new Date(lm).toISOString() : null };
}

const apiUrl = (path: string, version?: string) =>
  `${DATA_BASE}/${DATA_API_PATH}/${path}${version ? `?v=${encodeURIComponent(version)}` : ''}`;

let current: Meta | null = null;
export const currentMeta = () => current;

export interface CoreData { teams: Team[]; solo: SoloRow[]; meta: Meta }

export async function loadCore(): Promise<CoreData> {
  const metaRaw = await fetchJson(`${apiUrl('meta.json')}?t=${Math.floor(Date.now() / 60_000)}`).catch(() => null);
  if (metaRaw?.generatedAt) {
    const v = String(metaRaw.generatedAt);
    const [teamsFile, soloFile] = await Promise.all([fetchJson(apiUrl('teams.json', v)), fetchJson(apiUrl('solo.json', v))]);
    if (!teamsFile?.teams) throw new Error('teams.json is missing or has no teams list');
    const meta: Meta = {
      source: 'json', generatedAt: v, version: v,
      methodVersion: metaRaw.methodVersion != null ? String(metaRaw.methodVersion) : null,
      apiDegraded: metaRaw.source?.api === 'degraded',
      hasEventsFile: null,
    };
    current = meta;
    return {
      teams: teamsFile.teams.map(toTeam),
      solo: (soloFile?.solo ?? soloFile?.rows ?? (Array.isArray(soloFile) ? soloFile : [])).map(toSolo),
      meta,
    };
  }
  // Fallback: the CSV files the Python program writes today.
  const [ratings, solo] = await Promise.all([fetchCsv('ratings.csv'), fetchCsv('solo_scores.csv')]);
  if (!ratings) throw new Error('No data found. Expected /data/v1/meta.json or /data/ratings.csv');
  const stamp = ratings.lastModified;
  const meta: Meta = { source: 'csv', generatedAt: stamp, version: stamp ?? 'csv', methodVersion: null, apiDegraded: false, hasEventsFile: null };
  current = meta;
  return { teams: ratings.rows.filter((r) => r.team).map(toTeam), solo: (solo?.rows ?? []).filter((r) => r.team).map(toSolo), meta };
}

/** Cheap check used by the 60 second poll. Returns the newest stamp, or null when it cannot tell. */
export async function checkStamp(): Promise<string | null> {
  try {
    if (current?.source === 'json') {
      const m = await fetchJson(`${apiUrl('meta.json')}?t=${Math.floor(Date.now() / 60_000)}`);
      return m?.generatedAt ? String(m.generatedAt) : null;
    }
    const res = await fetch(`${CSV_BASE}/ratings.csv`, { method: 'HEAD', cache: 'no-store' });
    const lm = res.headers.get('last-modified');
    return lm ? new Date(lm).toISOString() : null;
  } catch {
    return null;
  }
}

// ---- Optional files. Each returns null when the backend has not published it yet. ----
const memo = new Map<string, Promise<any>>();
function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!memo.has(key)) memo.set(key, fn().catch((e) => { memo.delete(key); throw e; }));
  return memo.get(key)!;
}
export const clearCaches = () => memo.clear();

export const loadEvents = () =>
  once<EventInfo[] | null>('events', async () => {
    const f = await fetchJson(apiUrl('events.json', current?.version));
    if (!f) return null;
    const list = Array.isArray(f) ? f : f.events ?? [];
    return list.map(toEvent);
  });

export const loadEvent = (id: string) =>
  once<EventDetail | null>(`event:${id}`, async () => {
    const f = await fetchJson(apiUrl(`events/${encodeURIComponent(id)}.json`, current?.version));
    return f ? toEventDetail(f) : null;
  });

export const loadTeamDetail = (code: string) =>
  once<TeamDetail | null>(`team:${code}`, async () => {
    const f = await fetchJson(apiUrl(`teams/${encodeURIComponent(code)}.json`, current?.version));
    return f ? toTeamDetail(f) : null;
  });
