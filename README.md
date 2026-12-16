# RECF Scouting

Static site (Vite, React, TypeScript) for RECF Achieve: ratings, solo standings, teams, events with playoff brackets, compare, and a match predictor. Live at **https://recf-scouting.pages.dev** (Cloudflare Pages). No server code.

```bash
npm install
npm run dev                         # http://localhost:5173, reads live data from the data repo
npm test                            # 57 unit tests, including parsing real backend output
python tools/test_backend_contract.py   # checks the backend still writes every field the site reads
npm run build                       # type-checks, then writes dist/
```

## Where the data comes from

Everything is fetched **in the browser at runtime** from the data repo, never bundled:
`https://raw.githubusercontent.com/HHRobotic/recf-scout-data/main/out`

1. It reads `v1/meta.json`, then `v1/teams.json` and `v1/solo.json`. Event files (`v1/events.json`, `v1/events/<id>.json`) and team files (`v1/teams/<code>.json`) load on demand.
2. If the JSON is missing or half written it falls back to `ratings.csv` and `solo_scores.csv`. Events, match history, graphs and brackets then say "not published yet" instead of breaking.
3. The data repo rebuilds **every 10 minutes**. A visible page checks `meta.json` every **30 seconds** (hidden tabs do not poll, and every tab checks the instant it is shown again), then swaps the new data in by itself with a brief "New data loaded" note. No click, no reload. Worst case, new data appears about 30 seconds after GitHub serves it.
4. The footer shows "Updated X ago" from `meta.json` and turns amber after 60 minutes (`STALE_AFTER_MINUTES`). It needs `meta.json` to be rewritten each run, which your workflow does because it deletes the file before every run.
5. A data update never needs a website redeploy.

To read from somewhere else, set `VITE_CSV_BASE_URL` at build time (see `.env.example`).

## Pages

Ratings, Solo, Teams, Events (standings, matches, playoff bracket, alliances with title chances, teams), Stats (overview and region comparison), Compare, Predict, Watchlist.

## Phones

Ratings and Solo show cards only (a wide table is hard to read on a phone). The Events list, Event standings and teams, and the Watchlist are cards too. Compare, Predict and the small tables stay tables and scroll sideways at a readable width.

## Deploying (GitHub to Cloudflare Pages)

Repo: **HHRobotic/recf-scouting**. `.github/workflows/deploy.yml` tests, builds and deploys with Wrangler on every push to `main`, on pull requests (build and test only), and when started by hand. It has **no schedule**, because the site reads its data live.

One-time setup:

1. Cloudflare: **Workers and Pages, Create, Pages, Upload assets**. Name the project exactly `recf-scouting` and upload any placeholder file.
2. Cloudflare: **My Profile, API Tokens, Create Token** with **Account, Cloudflare Pages, Edit**. Copy your **Account ID** from the dashboard.
3. GitHub repo **Settings, Secrets and variables, Actions**: add secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Push to `main`. Do **not** also connect the repo through Cloudflare's Git integration, or every push deploys twice.

## Where things live

| File | What |
| --- | --- |
| `src/config/constants.ts` | Site name and URL, data URL, update and polling timings, weights, tiers, predictor and Elo constants |
| `src/config/copy.ts` | **All** user-facing text |
| `src/config/features.ts`, `nav.ts`, `columns.tsx`, `metrics.ts` | Feature flags, tabs, Ratings columns, metric names |
| `src/styles/theme.css` | Theme tokens (the only place with hex colors) |
| `src/data/adapters.ts` | The only file that knows raw field names |
| `src/data/standings.ts`, `bracket.ts`, `predict.ts`, `teamEvents.ts` | Event standings, playoff bracket, match predictor, per-team event lookups |
| `tools/` | A copy of the backend, a generator that runs it on synthetic matches, and the contract test |
| `tests/fixtures/backend/` | Real backend output (from synthetic matches) used by the unit tests |

## Recipes

**Add a Ratings column.** Add one object to `RATINGS_COLS` in `config/columns.tsx`. Mark it `fixed: true` only if it is always narrow (grade, a count); every other column shares the width equally.

**Add a metric.** `config/metrics.ts` and its tooltip in `copy.ts`. For a new backend field, add it to `types.ts` and `adapters.ts`.

**Add a page.** Create the page, add a `<Route>` in `App.tsx` and an entry in `config/nav.ts`.

**Change text or the name.** `config/copy.ts`; the name and URL are in `config/constants.ts` (also `index.html` and `public/social.svg`).

**Turn off a feature.** Set its flag to `false` in `config/features.ts`.

**Test against new backend data.** `python tools/backend_fixture.py /tmp/out`, copy `/tmp/out` to `dist/data/`, build with `VITE_CSV_BASE_URL=/data`. Replace `tools/recf_elo.py` with your latest first. It is synthetic data: never deploy it.

## License

You may use, change, and share this code for noncommercial purposes under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Selling it or using it commercially needs permission from HHRobotic. Libraries and fonts keep their own licenses. The data it reads is published separately in recf-scout-data.
