# RECF Scouting

Static site (Vite, React, TypeScript) for RECF Achieve: ratings, solo standings, teams, events with playoff brackets, compare, and a match predictor. Live at **https://recf-scouting.pages.dev** (Cloudflare Pages). No server code.

```bash
npm install
npm run dev        # http://localhost:5173, reads the live data from the data repo
npm test           # 31 unit tests (ranks, adapters, predictor, similar teams, bracket shapes)
npm run build      # type-checks, then writes dist/
```

## Where the data comes from

Everything is fetched **in the browser at runtime** from the data repo, never bundled:

`https://raw.githubusercontent.com/HHRobotic/recf-scout-data/main/out`

1. The site first reads `v1/meta.json`, then `v1/teams.json` and `v1/solo.json`. Those are written by `recf_elo.py` every hour. Event files (`v1/events.json`, `v1/events/<id>.json`) and team files (`v1/teams/<code>.json`) are read on demand.
2. If the JSON is missing or half written, it falls back to `ratings.csv` and `solo_scores.csv` in the same folder. Events, match history, graphs and brackets then show a "not published yet" message instead of breaking.
3. Requests are cache-busted (`?t=` and `?v=<generatedAt>`, `cache: no-store`), so visitors get new data within a minute of it being committed. **A data update never needs a website redeploy.**
4. The footer shows "Updated X ago" from `meta.json`, turns amber after 3 hours (`STALE_AFTER_HOURS`), and notes when the backend reports an incomplete run. The site checks for a newer build every 5 minutes and offers a refresh button.

To read from somewhere else, set `VITE_CSV_BASE_URL` at build time (see `.env.example`).

## Deploying (GitHub to Cloudflare Pages)

The repo is **HHRobotic/recf-scouting**. `.github/workflows/deploy.yml` tests, builds, and deploys with Wrangler direct upload, on every push to `main`, on pull requests (build and test only), manually, and **hourly at minute 37**. The hourly run skips the deploy when nothing is new (same data commit already deployed), which keeps you well inside Cloudflare's limits.

One-time setup:

1. Cloudflare dashboard: **Workers and Pages, Create, Pages, Upload assets**, name the project exactly `recf-scouting` (this gives `recf-scouting.pages.dev`). Upload any placeholder file to create it.
2. Cloudflare: **My Profile, API Tokens, Create Token**, template "Edit Cloudflare Workers" or a custom token with **Account, Cloudflare Pages, Edit**. Copy your **Account ID** from the dashboard sidebar.
3. GitHub repo **Settings, Secrets and variables, Actions, New repository secret**: add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Push to `main`, or run the workflow from the Actions tab. Do **not** also connect the repo through Cloudflare's Git integration, or every push will deploy twice.

`public/_redirects` sends every route to `index.html` (single page app) and `public/_headers` sets caching.

## Where things live

| File | What |
| --- | --- |
| `src/config/constants.ts` | Site name and URL, data URL, weights, tiers, predictor and Elo constants, thresholds |
| `src/config/copy.ts` | **All** user-facing text |
| `src/config/features.ts` | Feature flags |
| `src/config/columns.tsx` | Ratings columns and presets |
| `src/config/metrics.ts`, `nav.ts` | Metric names and tooltips; tabs |
| `src/styles/theme.css` | Theme tokens (the only place with hex colors) |
| `src/data/adapters.ts` | The only file that knows raw field names |
| `src/data/bracket.ts` | Playoff bracket builder (any alliance count) |
| `data-repo-addon/` | Optional step for the **data** repo (Elo change per match), plus tests |

## Recipes

**Add a Ratings column.** Add one object to `RATINGS_COLS` in `config/columns.tsx` (`key`, `label`, `width`, `sort`, `cell`, `csv`, `presets`). Sorting, the Columns menu and CSV export pick it up.

**Add a metric.** Add to `METRICS` in `config/metrics.ts` and its tooltip to `copy.ts`. For a new backend field, add it to `Team` in `data/types.ts` and map it in `toTeam` in `data/adapters.ts`.

**Add a page.** Create `src/pages/MyPage.tsx`, add a `<Route>` in `App.tsx` and an entry in `config/nav.ts`.

**Change text or the name.** `config/copy.ts`; the name and URL are in `config/constants.ts` (also `index.html` and `public/social.svg` for the share card).

**Turn off a feature.** Set its flag to `false` in `config/features.ts`.

**Predictor.** Blend weight is `ENSEMBLE_ELO_WEIGHT`; range width is `RANGE_MARGIN`; Elo constants mirror `recf_elo.py` and must be updated if you change them there.
