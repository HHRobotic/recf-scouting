// Every tunable number and name lives here. Change it once, it changes everywhere.

export const SITE_NAME = 'RECF Scout';
/** The wordmark is drawn from SITE_NAME: first word muted, the rest in the accent color. */
export const [SITE_WORD_A, ...SITE_REST] = SITE_NAME.split(' ');
export const SITE_WORD_B = SITE_REST.join(' ');

export const VALUE_LABEL = 'Team Rating';
export const VALUE_SHORT = 'Team Rating';

/** Where the backend publishes JSON. Set VITE_DATA_BASE_URL at build time to point at GitHub Pages. */
export const DATA_BASE: string = (import.meta.env.VITE_DATA_BASE_URL as string | undefined) ?? '/data';
export const DATA_API_PATH = 'v1'; // backend contract version folder
/** CSV files bundled with the site, used until the backend publishes JSON. */
export const CSV_BASE = DATA_BASE;

export const STALE_AFTER_HOURS = 3;
export const MANIFEST_POLL_MS = 60_000;

export const PROVISIONAL_MATCHES = 5;
export const ALLIANCE_SIZE = 2; // 1 to 3
export const COMPARE_MAX = 4;
export const RECENT_MAX = 8;

// Match predictor
export const ENSEMBLE_ELO_WEIGHT = 0.5; // 0.5 means Elo and TrueSkill count equally
export const CLOSE_MATCH_MARGIN = 8; // within 8 points of 50% reads as "Close match"
export const CONFIDENCE_HIGH_MATCHES = 25;
export const CONFIDENCE_MEDIUM_MATCHES = 10;
export const TRUESKILL_BETA = 25 / 6;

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

// Strength chips: share of teams that counts as "top"
export const STRENGTH_CODING_TOP = 0.15;
export const STRENGTH_DRIVING_TOP = 0.15;
export const STRENGTH_DPR_TOP = 0.1;
export const STRENGTH_OPR_TOP = 0.1;

export const TABLE_ROW_PX = { desktop: 36, compact: 30, mobile: 44 };
export const PAGE_SIZE_CARDS = 40;

/** Events whose name matches this are treated as test or demo events. */
export const TEST_EVENT_PATTERN = /\b(test|demo|sandbox)\b/i;
