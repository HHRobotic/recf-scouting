// Fetching and caching.
// The data repo publishes a v1/ folder of JSON (meta, teams, solo, events, per-event, per-team) plus two CSVs.
// The site prefers the JSON and falls back to the CSVs if the JSON is missing or half written.
// Everything is fetched at runtime from the data repo. Nothing is bundled.
import Papa from 'papaparse';
import { CSV_BASE, DATA_REPO, DATA_REPO_FILE, DETAIL_PATH } from '../config/constants';
import { toEvent, toEventDetail, toSolo, toTeam, toTeamDetail } from './adapters';
import type { EventDetail, EventInfo, Meta, SoloRow, Team, TeamDetail } from './types';

const bust = () => `t=${Date.now()}`;
const noStore: RequestInit = { cache: 'no-store' };
const v1 = (path: string) => `${CSV_BASE}/${DETAIL_PATH}/${path}`;

/** Returns parsed JSON, or null when the file does not exist (404, or a hosting fallback page). Throws on real failures. */
async function fetchJson(url: string, init?: RequestInit): Promise<any | null> {
  const res = await fetch(url, init);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  if (text.trimStart().startsWith('<')) return null;
  return JSON.parse(text);
}

async function fetchCsv(file: string): Promise<Record<string, string>[]> {
  const res = await fetch(`${CSV_BASE}/${file}?${bust()}`, noStore);
  if (!res.ok) throw new Error(`Could not load ${file} (HTTP ${res.status})`);
  const text = await res.text();
  if (text.trimStart().startsWith('<')) throw new Error(`${file} came back as a web page, not a CSV`);
  return Papa.parse<Record<string, string>>(text, {
    header: true, skipEmptyLines: true, transformHeader: (h) => h.replace(/^\uFEFF/, '').trim(),
  }).data;
}

/** Last commit time of ratings.csv, used only when meta.json is not available. */
async function commitTime(): Promise<string | null> {
  try {
    const key = 'scouting.commitStamp';
    const cached = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { at: number; iso: string } | null;
    if (cached && Date.now() - cached.at < 600_000) return cached.iso;
    const r = await fetch(`https://api.github.com/repos/${DATA_REPO}/commits?path=${encodeURIComponent(DATA_REPO_FILE)}&per_page=1`);
    if (!r.ok) return null;
    const iso = (await r.json())?.[0]?.commit?.committer?.date as string | undefined;
    if (iso) sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), iso }));
    return iso ?? null;
  } catch { return null; }
}

let jsonMode = false;
let version = '';
// The per-event and per-team loaders must not run until loadCore has decided between JSON and CSV mode,
// otherwise a page opened directly (for example /event/9001) asks too early and wrongly gets "missing".
let markReady: () => void = () => {};
const coreReady = new Promise<void>((resolve) => { markReady = resolve; });
export const currentVersion = () => version;
export const isJsonMode = () => jsonMode;

export interface CoreData { teams: Team[]; solo: SoloRow[]; meta: Meta }

async function loadJsonCore(): Promise<CoreData | null> {
  const m = await fetchJson(`${v1('meta.json')}?${bust()}`, noStore);
  if (!m?.generatedAt) return null;
  const gen = String(m.generatedAt);
  const q = `?v=${encodeURIComponent(gen)}`;
  const [teams, solo] = await Promise.all([fetchJson(v1('teams.json') + q), fetchJson(v1('solo.json') + q)]);
  if (!Array.isArray(teams?.teams)) return null;
  const meta: Meta = {
    generatedAt: gen, freshness: 'built', source: 'json', version: gen,
    methodVersion: m.methodVersion != null ? String(m.methodVersion) : null,
    degraded: m.source?.api === 'degraded' || (Array.isArray(m.incomplete) && m.incomplete.length > 0),
  };
  const levels: Record<string, number> = await fetchJson(v1('team_levels.json') + q).catch(() => null) ?? {};
  return { teams: teams.teams.map(toTeam).map((t: Team) => adjustForDifficulty(t, levels[t.team])), solo: (solo?.solo ?? []).map(toSolo), meta };
}

export async function loadCore(): Promise<CoreData> {
  try { return await loadCoreInner(); } finally { markReady(); }
}

async function loadCoreInner(): Promise<CoreData> {
  let data: CoreData | null = null;
  try { data = await loadJsonCore(); } catch { data = null; } // missing, half written, or unreachable: use the CSVs
  if (!data) {
    const [ratings, solo, stamp] = await Promise.all([fetchCsv('ratings.csv'), fetchCsv('solo_scores.csv').catch(() => []), commitTime()]);
    data = {
      teams: ratings.filter((r) => r.team).map(toTeam), solo: solo.filter((r) => r.team).map(toSolo),
      meta: { generatedAt: stamp, freshness: stamp ? 'changed' : 'unknown', source: 'csv', version: stamp ?? 'csv', methodVersion: null, degraded: false },
    };
  }
  jsonMode = data.meta.source === 'json';
  version = data.meta.version;
  return data;
}

/** Cheap check used by the poll. Returns the newest stamp, or null when it cannot tell. */
export async function checkStamp(): Promise<string | null> {
  try {
    if (jsonMode) return (await fetchJson(`${v1('meta.json')}?${bust()}`, noStore))?.generatedAt ?? null;
    sessionStorage.removeItem('scouting.commitStamp');
    return await commitTime();
  } catch { return null; }
}

// ---- Per-event and per-team files. Only exist in JSON mode; each returns null when missing. ----
const memo = new Map<string, Promise<any>>();
function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!memo.has(key)) memo.set(key, coreReady.then(fn).catch((e) => { memo.delete(key); throw e; }));
  return memo.get(key)!;
}
export const clearCaches = () => memo.clear();
// The version in the URL changes every build, so each build's files are fetched once and then cached.
const detail = (path: string) => fetchJson(`${v1(path)}?v=${encodeURIComponent(version)}`);

export const loadEvents = () =>
  once<EventInfo[] | null>('events', async () => {
    if (!jsonMode) return null;
    const f = await detail('events.json');
    return f ? (Array.isArray(f) ? f : f.events ?? []).map(toEvent) : null;
  });

export const loadEvent = (id: string) =>
  once<EventDetail | null>(`event:${id}`, async () => {
    if (!jsonMode) return null;
    const f = await detail(`events/${encodeURIComponent(id)}.json`);
    if (!f) return null;
    // Red win chances from before the event, written by the data repo. Optional: without them the look-back uses Elo.
    const pre = await detail(`predictions/${encodeURIComponent(id)}.json`).catch(() => null);
    return { ...toEventDetail(f), pre: (pre ?? undefined) as Record<string, number> | undefined };
  });

export const loadTeamDetail = (code: string) =>
  once<TeamDetail | null>(`team:${code}`, async () => {
    if (!jsonMode) return null;
    const safe = code.replace(/[^A-Za-z0-9._-]/g, '_'); // the backend writes safe file names
    const f = await detail(`teams/${encodeURIComponent(safe)}.json`);
    return f ? toTeamDetail(f) : null;
  });

export interface AccuracyRow { region: string; matches: number; model: number; elo: number }
export const loadAccuracy = () =>
  once<{ overall: AccuracyRow; regions: AccuracyRow[] } | null>('accuracy', async () => (jsonMode ? ((await detail('accuracy.json')) as any) : null));

export interface EventLevel { level: number; win: number; top: number; playoff: number; margin: number }
export const loadLevels = () =>
  once<Record<string, EventLevel> | null>('levels', async () => (jsonMode ? ((await detail('levels.json')) as any) : null));

export const loadTeamLevels = () =>
  once<Record<string, number> | null>('teamLevels', async () => (jsonMode ? ((await detail('team_levels.json')) as any) : null));

/** Team Rating moves with how tough the team's events were: 50 is typical, and the change is at most about 7 points. */
export function adjustForDifficulty(t: Team, level: number | undefined): Team {
  if (t.value == null || level == null) return t;
  return { ...t, value: Math.max(0, Math.min(100, Math.round(t.value + (level - 50) * 0.15))) };
}
