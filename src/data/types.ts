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
  teams: { code: string; name: string; sitting: boolean }[];
}
export interface EventMatch {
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
export interface EventDetail extends EventInfo {
  matchList: EventMatch[];
  solo: { team: string; driver: number | null; programming: number | null; total: number | null }[];
  teamStats: { team: string; matches: number; ccwm: number | null; opr: number | null; dpr: number | null }[];
}

export interface TeamDetail {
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
  }[];
  history: { eventId: string; at: string | null; rating: number | null; tsMu: number | null; tsSigma: number | null; value: number | null }[];
}

export interface Meta {
  source: 'json' | 'csv';
  /** ISO time the data was built, or the file's Last-Modified time for CSV. Null when unknown. */
  generatedAt: string | null;
  /** Used for cache-busting detail files. */
  version: string;
  methodVersion: string | null;
  apiDegraded: boolean;
  hasEventsFile: boolean | null;
}
