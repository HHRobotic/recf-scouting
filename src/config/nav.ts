// Navigation registry. Add, remove, or reorder a page here (and add its route in App.tsx).
import type { FeatureKey } from './features';

export interface NavItem {
  key: string;
  path: string;
  label: string;
  icon: string;
  /** Paths that should highlight this tab (team pages highlight Teams). */
  match: string[];
  feature?: FeatureKey;
}

export const NAV: NavItem[] = [
  { key: 'ratings', path: '/ratings', label: 'Ratings', icon: 'bars', match: ['/ratings'] },
  { key: 'solo', path: '/solo', label: 'Solo', icon: 'target', match: ['/solo'] },
  { key: 'teams', path: '/teams', label: 'Teams', icon: 'users', match: ['/teams', '/team/'] },
  { key: 'events', path: '/events', label: 'Events', icon: 'calendar', match: ['/events', '/event/'], feature: 'events' },
  { key: 'stats', path: '/stats', label: 'Stats', icon: 'chart', match: ['/stats'], feature: 'stats' },
  { key: 'compare', path: '/compare', label: 'Compare', icon: 'compare', match: ['/compare'], feature: 'compare' },
  { key: 'predict', path: '/predict', label: 'Predict', icon: 'scale', match: ['/predict'], feature: 'predictor' },
];

/** Names used for the "Back to ..." link on team pages. */
export const PAGE_LABELS: Record<string, string> = {
  '/ratings': 'Ratings',
  '/solo': 'Solo Standings',
  '/teams': 'Teams',
  '/events': 'Events',
  '/event/': 'Event',
  '/predict': 'Match Predictor',
  '/watchlist': 'Watchlist',
  '/compare': 'Compare',
};
