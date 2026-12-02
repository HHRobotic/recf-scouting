// Feature flags. Set a flag to false to hide its nav item, route, and buttons.
export const FEATURES = {
  predictor: true,
  stats: true,
  watchlist: true,
  notes: true,
  compare: true,
  events: true,
  printSheet: true,
  charts: true,
  commandPalette: true,
  /** Ratings row click opens the quick-preview drawer. Off = row click goes to the team page. */
  ratingsRowDrawer: true,
};
export type FeatureKey = keyof typeof FEATURES;
