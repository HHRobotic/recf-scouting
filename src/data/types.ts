export type Grade = 'High School' | 'Middle School';

export interface Team {
  team: string;
  name: string;
  organization: string | null;
  region: string;
  grade: Grade | null;
  value: number | null;
  valueElo: number | null;
  valueTs: number | null;
  valueCcwm: number | null;
  valueSolo: number | null;
  eloRank: number | null;
  rating: number | null; // raw Elo
  adjRating: number | null; // shown as "Elo"
  matches: number;
  wins: number;
  losses: number;
  ties: number;
  events: number;
  component: number | null;
  mainComponent: boolean;
  ranked: boolean;
  tsRank: number | null;
  tsRating: number | null;
  tsMu: number | null;
  tsSigma: number | null;
  ccwmRank: number | null;
  ccwmAvg: number | null;
  oprAvg: number | null;
  dprAvg: number | null;
  score: number | null; // solo combined
  coding: number | null;
  driving: number | null;
  lastMatchAt: string | null;
  winPct: number | null;
  provisional: boolean;
}

export interface SoloRow {
  rank: number;
  team: string;
  name: string;
  eventRegion: string;
  grade: Grade | null;
  score: number;
  coding: number;
  driving: number;
  bestCoding: number | null;
  bestDriving: number | null;
  event: string | null;
  eventId: string | null;
  events: number | null;
  coding2: number | null;
  driving2: number | null;
  coding3: number | null;
  driving3: number | null;
  /** Names of the 2nd and 3rd best events, when the backend provides them. */
  event2: string | null;
  event3: string | null;
}

export type EventUiStatus = 'current' | 'upcoming' | 'past';

export interface EventInfo {
  id: string;
  code: string | null;
  name: string;
  start: string | null;
  end: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  level: string | null;
  eventType: string | null;
  backendStatus: string | null;
  matches: number;
  teams: number;
  live: boolean;
  isTest: boolean;
  ui: EventUiStatus;
  hasData: boolean;
}

export interface MatchSide {
  score: number | null;
  teams: { code: string; name: string; sitting: boolean; eloDelta: number | null; eloAfter: number | null; /** Raw Elo going into this match. */ eloBefore?: number | null }[];
}
export interface EventMatch {
  division: string | null;
  /** True when the time is the backend's estimate (the match had no scheduled time). */
  timeEstimated: boolean;
  id: string;
  name: string;
  round: number;
  instance: number;
  matchnum: number;
  scheduled: string | null;
  field: string | null;
  scored: boolean;
  red: MatchSide;
  blue: MatchSide;
}
export interface Ranking {
  division: string; rank: number | null; team: string; name: string;
  wins: number | null; losses: number | null; ties: number | null; wp: number | null; ap: number | null; sp: number | null;
  highScore: number | null; averagePoints: number | null;
}
export interface RegisteredTeam { code: string; name: string; organization: string | null; grade: Grade | null; region: string | null }
export interface EventDetail extends EventInfo {
  /** Red's chance per match as of before the event, keyed by match name and sorted red team codes. */
  pre?: Record<string, number>;
  divisions: { id: string; name: string }[];
  /** Official qualification rankings from the RECF, when published. */
  rankings: Ranking[];
  /** Registered teams. Present for upcoming events too, so scouting works before matches exist. */
  registered: RegisteredTeam[];
  matchList: EventMatch[];
  solo: { team: string; driver: number | null; programming: number | null; total: number | null }[];
  teamStats: { team: string; matches: number; ccwm: number | null; opr: number | null; dpr: number | null }[];
}

export interface UpcomingEvent { eventId: string; name: string; start: string | null; end: string | null; city: string | null; region: string | null; live: boolean }

export interface TeamDetail {
  /** Current and upcoming events this team is registered for. Null when the data repo does not provide the list. */
  upcomingEvents: UpcomingEvent[] | null;
  events: {
    eventId: string; name: string; start: string | null; region: string | null;
    matches: number; wins: number; losses: number; ties: number;
    ccwm: number | null; opr: number | null; dpr: number | null;
    driver: number | null; programming: number | null;
  }[];
  matches: {
    eventId: string; name: string; scheduled: string | null; color: 'red' | 'blue' | string;
    partners: string[]; opponents: string[]; scoreFor: number | null; scoreAgainst: number | null;
    result: string; sitting: boolean; round: number | null; matchLabel: string | null;
    scored: boolean; field: string | null; instance: number; matchnum: number;
    /** Rating points this team gained or lost in the match, and its rating afterwards. Null when not published. */
    eloDelta: number | null; eloAfter: number | null; eloBefore: number | null; timeEstimated: boolean;
    /** Rating change for every team in the match, by team code. Filled in from the event file when available. */
    deltas: Record<string, number>;
  }[];
  history: { eventId: string; at: string | null; rating: number | null; adjRating: number | null; tsMu: number | null; tsSigma: number | null; tsRating: number | null; value: number | null; matches: number | null }[];
}

export interface Meta {
  /** When the data was built (meta.json), or when the CSV last changed in the data repo. Null when unknown. */
  generatedAt: string | null;
  /** 'built' = the data repo says when it ran. 'changed' = only the last commit time is known, so quiet hours look old. */
  freshness: 'built' | 'changed' | 'unknown';
  /** 'json' = the full v1 files; 'csv' = only the two CSVs were available. */
  source: 'json' | 'csv';
  methodVersion: string | null;
  /** True when the data repo says some events could not be fully loaded on its last run. */
  degraded: boolean;
  /** Used to cache-bust the per-event and per-team files. */
  version: string;
}
