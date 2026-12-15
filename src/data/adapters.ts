// The only file that knows raw column names. If the backend renames a field, fix it here.
import { PROVISIONAL_MATCHES, TEST_EVENT_PATTERN } from '../config/constants';
import type { EventDetail, EventInfo, EventMatch, Grade, SoloRow, Team, TeamDetail, MatchSide } from './types';
import { captainsFirst } from './standings';

type Raw = Record<string, any>;

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
};
export const str = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};
const bool = (v: unknown): boolean => v === true || /^(true|1|yes)$/i.test(String(v ?? ''));
const grade = (v: unknown): Grade | null => {
  const s = str(v);
  if (!s) return null;
  if (/^(hs|high)/i.test(s)) return 'High School';
  if (/^(ms|middle)/i.test(s)) return 'Middle School';
  return null;
};
/** The backend writes the estimated time without a zone. It is UTC, so say so, or the browser reads it as local time. */
export const utc = (v: unknown): string | null => {
  const s = str(v);
  return s && !/(Z|[+-]\d\d:?\d\d)$/.test(s) ? `${s}Z` : s;
};
export const pick = (r: Raw, ...keys: string[]) => {
  for (const k of keys) if (r[k] !== undefined) return r[k];
  return undefined;
};

export function toTeam(r: Raw): Team {
  const matches = num(r.matches) ?? 0;
  const wins = num(r.wins) ?? 0;
  const losses = num(r.losses) ?? 0;
  const ties = num(r.ties) ?? 0;
  const tsRank = num(r.ts_rank);
  const ranked = r.ranked !== undefined ? bool(r.ranked) : matches >= PROVISIONAL_MATCHES && tsRank !== null;
  return {
    team: String(r.team).trim(),
    name: str(r.name) ?? '',
    organization: str(r.organization),
    region: str(r.region) ?? 'Unknown',
    grade: grade(r.grade),
    value: num(r.value),
    valueElo: num(r.value_elo),
    valueTs: num(r.value_ts),
    valueCcwm: num(r.value_ccwm),
    valueSolo: num(r.value_solo),
    eloRank: num(r.rank),
    rating: num(r.rating),
    adjRating: num(r.adj_rating),
    matches, wins, losses, ties,
    events: num(r.events) ?? 0,
    component: num(r.component),
    mainComponent: r.main_component === undefined ? true : bool(r.main_component),
    ranked,
    tsRank,
    tsRating: num(r.ts_rating),
    tsMu: num(r.ts_mu),
    tsSigma: num(r.ts_sigma),
    ccwmRank: num(r.ccwm_rank),
    ccwmAvg: num(r.ccwm_avg),
    oprAvg: num(r.opr_avg),
    dprAvg: num(r.dpr_avg),
    score: num(r.score),
    coding: num(r.coding),
    driving: num(r.driving),
    lastMatchAt: str(r.last_match_at),
    winPct: matches > 0 ? (wins + 0.5 * ties) / matches : null,
    provisional: !ranked,
  };
}

export function toSolo(r: Raw): SoloRow {
  return {
    rank: num(r.rank) ?? 0,
    team: String(r.team).trim(),
    name: str(r.name) ?? '',
    eventRegion: str(r.event_region) ?? '',
    grade: grade(r.grade),
    score: num(r.score) ?? 0,
    coding: num(r.coding) ?? 0,
    driving: num(r.driving) ?? 0,
    bestCoding: num(r.best_coding),
    bestDriving: num(r.best_driving),
    event: str(r.event),
    eventId: str(r.event_id),
    events: num(r.events),
    coding2: num(r.coding_2nd),
    driving2: num(r.driving_2nd),
    coding3: num(r.coding_3rd),
    driving3: num(r.driving_3rd),
    // Not in the data today. When the backend adds these, they show up without any UI change.
    event2: str(r.event_2nd),
    event3: str(r.event_3rd),
  };
}

const dayMs = 86_400_000;
export function eventUiStatus(start: string | null, end: string | null, live: boolean, now = Date.now()) {
  const s = start ? Date.parse(start) : NaN;
  const e = end ? Date.parse(end) : s;
  if (live) return 'current' as const;
  if (Number.isFinite(s) && s > now) return 'upcoming' as const;
  if (Number.isFinite(e) && now <= e + dayMs) return 'current' as const;
  return 'past' as const;
}

export function toEvent(r: Raw): EventInfo {
  const matches = (Array.isArray(r.matches) ? null : num(r.matches)) ?? num(r.scored_matches) ?? 0;
  const backendStatus = str(r.status);
  const live = bool(r.live);
  const name = str(r.name) ?? `Event ${r.id}`;
  const ui = eventUiStatus(str(r.start), str(r.end), live);
  return {
    id: String(r.id),
    code: str(r.code),
    name,
    start: str(r.start),
    end: str(r.end),
    city: str(r.city),
    region: str(r.region),
    country: str(r.country),
    level: str(r.level),
    eventType: str(r.event_type),
    backendStatus,
    matches,
    teams: (Array.isArray(r.teams) ? null : num(r.teams)) ?? num(r.team_count) ?? 0,
    live,
    isTest: r.is_test !== undefined ? bool(r.is_test) : TEST_EVENT_PATTERN.test(name),
    ui,
    hasData: matches > 0 || ui === 'upcoming' || ui === 'current',
  };
}

/**
 * The API lists each alliance's teams in the opposite order to how an event displays them, so the order is reversed here, once, for every page.
 * That usually matches the order seen at the competition in every other match.
 */
const side = (s: Raw | undefined): MatchSide => ({
  score: num(s?.score),
  teams: (s?.teams ?? []).map((t: Raw) => ({ code: String(t.code ?? t.number ?? ''), name: str(t.name) ?? '', sitting: bool(t.sitting), eloDelta: num(t.elo_delta), eloAfter: num(t.elo_after), eloBefore: num(t.elo_before) })).reverse(),
});
export function toEventDetail(r: Raw): EventDetail {
  const info = toEvent(r);
  const matchList: EventMatch[] = (r.matches ?? []).map((m: Raw) => ({
    division: m.division == null ? null : String(m.division),
    id: String(m.id), name: str(m.name) ?? '', round: num(m.round) ?? 2, instance: num(m.instance) ?? 1,
    matchnum: num(m.matchnum) ?? 0, scheduled: utc(m.scheduled_est ?? m.scheduled), timeEstimated: m.time_estimated === true || (m.scheduled_est == null && m.scheduled == null),
    field: str(m.field), scored: m.scored !== false,
    red: side(m.red), blue: side(m.blue),
  })).filter((m: EventMatch) => m.red.teams.length > 0 && m.blue.teams.length > 0); // placeholder matches with no teams are noise
  return captainsFirst({
    ...info,
    // A loaded detail file proves the event has results when it has matches.
    hasData: info.hasData || matchList.length > 0,
    divisions: (r.divisions ?? []).map((d: Raw) => ({ id: String(d.id), name: str(d.name) ?? `Division ${d.id}` })),
    rankings: (r.rankings ?? []).map((k: Raw) => ({
      division: String(k.division ?? ''), rank: num(k.rank), team: String(k.team), name: str(k.name) ?? '',
      wins: num(k.wins), losses: num(k.losses), ties: num(k.ties), wp: num(k.wp), ap: num(k.ap), sp: num(k.sp),
      highScore: num(k.high_score), averagePoints: num(k.average_points),
    })),
    registered: (Array.isArray(r.teams) ? r.teams : []).map((t: Raw) => ({ code: String(t.code), name: str(t.name) ?? '', organization: str(t.organization), grade: grade(t.grade), region: str(t.region) })),
    matchList,
    solo: (r.solo ?? []).map((s: Raw) => ({ team: String(s.team), driver: num(s.driver), programming: num(s.programming), total: num(s.total) })),
    teamStats: (r.team_stats ?? []).map((s: Raw) => ({ team: String(s.team), matches: num(s.matches) ?? 0, ccwm: num(s.ccwm), opr: num(s.opr), dpr: num(s.dpr) })),
  });
}

export function toTeamDetail(r: Raw): TeamDetail {
  const events = (r.events ?? []).map((e: Raw) => ({
    eventId: String(e.event_id), name: str(e.name) ?? '', start: str(e.start), region: str(e.region),
    matches: num(e.matches) ?? 0, wins: num(e.wins) ?? 0, losses: num(e.losses) ?? 0, ties: num(e.ties) ?? 0,
    ccwm: num(e.ccwm), opr: num(e.opr), dpr: num(e.dpr), driver: num(e.driver), programming: num(e.programming),
  }));
  // Match rows carry the match name ("Q12"), not the event name, so look the event up.
  const eventName = new Map<string, string>(events.map((e: { eventId: string; name: string }) => [e.eventId, e.name]));
  return {
    upcomingEvents: Array.isArray(r.upcoming_events)
      ? r.upcoming_events.map((e: Raw) => ({ eventId: String(e.event_id), name: str(e.name) ?? '', start: str(e.start), end: str(e.end), city: str(e.city), region: str(e.region), live: bool(e.live) }))
      : null,
    events,
    matches: (r.matches ?? []).map((m: Raw) => ({
      eventId: String(m.event_id), name: eventName.get(String(m.event_id)) ?? str(m.event_name) ?? '', scheduled: utc(m.scheduled_est ?? m.scheduled), timeEstimated: m.time_estimated === true, color: str(m.color) ?? '',
      partners: m.partners ?? [], opponents: m.opponents ?? [], scoreFor: num(m.score_for), scoreAgainst: num(m.score_against),
      result: str(m.result) ?? '', sitting: bool(m.sitting), round: num(m.round), matchLabel: str(m.match_label) ?? str(m.name),
      scored: m.scored !== false, field: str(m.field), instance: num(m.instance) ?? 0, matchnum: num(m.matchnum) ?? 0,
      eloDelta: num(m.elo_delta), eloAfter: num(m.elo_after), eloBefore: num(m.elo_before),
      deltas: Object.fromEntries(Object.entries(m.deltas ?? {}).map(([k, v]) => [k, num(v)]).filter(([, v]) => v != null)) as Record<string, number>,
    })),
    history: (r.history ?? []).map((h: Raw) => ({
      eventId: String(h.event_id), at: str(h.at), rating: num(h.rating), adjRating: num(h.adj_rating), tsMu: num(h.ts_mu), tsSigma: num(h.ts_sigma),
      tsRating: num(h.ts_rating), value: num(h.value), matches: num(h.matches),
    })),
  };
}
