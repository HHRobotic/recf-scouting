// Every tunable number and name lives here. Change it once, it changes everywhere.

export const SITE_NAME = 'RECF Scouting';
export const SITE_URL = 'https://scout.cozmotic.com';
/** The wordmark is drawn from SITE_NAME: first word muted, the rest in the accent color. */
export const [SITE_WORD_A, ...SITE_REST] = SITE_NAME.split(' ');
export const SITE_WORD_B = SITE_REST.join(' ');

export const VALUE_LABEL = 'Team Rating';
export const VALUE_SHORT = 'Team Rating';

/**
 * Where the data repo publishes its files (HHRobotic/recf-scout-data, branch main, folder out/).
 * Override at build time with VITE_CSV_BASE_URL. No trailing slash.
 */
export const CSV_BASE: string =
  ((import.meta.env.VITE_CSV_BASE_URL as string | undefined) || 'https://raw.githubusercontent.com/HHRobotic/recf-scout-data/main/out').replace(/\/+$/, '');
/** Optional extra files (events, per-team match history) live in <CSV_BASE>/v1/. Written by export_history.py. */
export const DETAIL_PATH = 'v1';
/** Used only for the "data last changed" time when the data repo has no meta.json. */
export const DATA_REPO = (import.meta.env.VITE_DATA_REPO as string | undefined) || 'HHRobotic/recf-scout-data';
export const DATA_REPO_FILE = 'out/ratings.csv';

/** The data repo rebuilds every 10 minutes. GitHub can start scheduled runs late, so warn only after an hour. */
export const DATA_UPDATE_MINUTES = 10;
export const STALE_AFTER_MINUTES = 60;
/**
 * How often a visible page checks for newer data. meta.json is a tiny file, so 30 seconds is cheap. Hidden tabs do not poll,
 * and every tab checks the moment it is shown again. The CSV-only fallback asks GitHub's API instead, which allows only 60
 * unauthenticated calls an hour, so it checks every 2 minutes.
 */
export const POLL_MS = 30_000;
export const POLL_CSV_MS = 120_000;

/** A scheduled match that is still unplayed this many days after its time (1 day = 24 hours) is hidden from a team's profile. */
export const STALE_UNPLAYED_DAYS = 1;
/**
 * Only Worlds-qualifying events (state and regional championships, signature events) and the World Championship play a best-of-three final.
 * Every other event has a single final match. This is tested against the event's level and name; if more than one final match was
 * actually played, the final is treated as best of three whatever this says.
 */
export const BEST_OF_THREE_FINALS_PATTERN = /world|national|regional|state|signature|championship/i;
export const PROVISIONAL_MATCHES = 5;
export const ALLIANCE_SIZE = 2; // Alliances are always two teams
export const COMPARE_MAX = 4;
export const RECENT_MAX = 8;

// Match predictor
export const ENSEMBLE_ELO_WEIGHT = 0.5; // 0.5 means Elo and TrueSkill count equally
export const CLOSE_MATCH_MARGIN = 8; // within 8 points of 50% reads as "Close match"
export const CONFIDENCE_HIGH_MATCHES = 25;
export const CONFIDENCE_MEDIUM_MATCHES = 10;
export const TRUESKILL_BETA = 25 / 6;
// Elo update constants. These mirror recf_elo.py and are used only to preview rating changes in the predictor.
export const ELO_K_MAX = 40, ELO_K_MIN = 16, ELO_K_DECAY_MATCHES = 30, ELO_WIN_FLOOR = 0.3, ELO_MAX_DELTA = 32;
export const RANGE_MARGIN = { Low: 10, Medium: 6, High: 3 } as const; // widens the win-chance range, in percentage points

// Team Rating weights shown in the breakdown (must match the backend config)
export const VALUE_PARTS = [
  { key: 'valueElo', label: 'Elo', weight: 30 },
  { key: 'valueTs', label: 'TrueSkill', weight: 25 },
  { key: 'valueCcwm', label: 'CCWM', weight: 15 },
  { key: 'valueSolo', label: 'Solo', weight: 30 },
] as const;

// Tiers: first match wins, so keep them in descending order.
export const TIERS = [
  { min: 85, label: 'Very high' },
  { min: 70, label: 'High' },
  { min: 55, label: 'Above average' },
  { min: 40, label: 'Average' },
  { min: 0, label: 'Below average' },
];
/** Badge outline steps (neutral, mid, pink). */
export const BADGE_STEPS = [55, 85];

// Team tickers ("Good driver", "High scoring"...). Each is "top X%" of a group; edit the shares here.
export const STRENGTH_CODING_TOP = 0.2; // coding score, among teams with a solo score
export const STRENGTH_DRIVING_TOP = 0.2; // driving score, among teams with a solo score
export const STRENGTH_ROUNDED_TOP = 0.3; // both coding and driving inside this share
export const STRENGTH_OPR_TOP = 0.15; // OPR, among ranked teams
export const STRENGTH_DPR_TOP = 0.15; // DPR (lower is better), among ranked teams
export const STRENGTH_CCWM_TOP = 0.1; // CCWM, among ranked teams
export const STRENGTH_WINRATE_TOP = 0.1; // win rate, among teams with at least STRENGTH_WINRATE_MIN_MATCHES matches
export const STRENGTH_WINRATE_MIN_MATCHES = 12;
export const STRENGTH_VETERAN_TOP = 0.1; // most matches played, among ranked teams
export const STREAK_MATCHES = 5; // "Hot streak": this many wins in a row, most recent first
export const IMPROVING_MATCHES = 8; // "Improving": Elo gained over this many most recent matches...
export const IMPROVING_ELO = 40; // ...is at least this much

/** Similar teams compare the four rating parts. A part one team has and the other lacks counts as this many points apart. */
export const SIMILAR_MISSING_PART_PENALTY = 25;
export const SIMILAR_COUNT = 5;

export const TABLE_ROW_PX = { desktop: 36, compact: 30, mobile: 44 };
export const PAGE_SIZE_CARDS = 40;

/** Events whose name matches this are treated as test or demo events. */
export const TEST_EVENT_PATTERN = /\b(test|demo|sandbox)\b/i;
