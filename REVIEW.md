# Review guide (round 2)

## 1. What changed in the backend, and what that did to the plan

Your new `recf_elo.py` now publishes the whole `out/v1/` JSON folder (meta, teams, solo, events, per-event, per-team). I read its `publish_json()` and tested against its real output, not a guess: `data-repo-addon/tests/backend_fixture.py` runs your actual pipeline on synthetic matches. That made most of last round's "backend still needs" list obsolete (official rankings, upcoming-event team lists, solo event names, `is_test`, build time are all there now). The site reads the JSON first and falls back to the two CSVs.

**Still missing from the backend: Elo points won or lost per match.** Four of your requests need it. I wrote `data-repo-addon/add_elo_deltas.py`, a small step that runs after `recf_elo.py` and adds those numbers to the JSON. Until you add it, those features show nothing (graph falls back to one point per event).

## 2. Your requests

| Request | Status |
| --- | --- |
| Elo over time graph | Done. Team Overview and History tabs. Per match once the add-on runs, otherwise per event. Plots **raw** Elo (the same scale as the match changes); the page says so |
| Previous matches section | Done. Matches tab on every team page, filter by event and round, includes scheduled matches |
| Elo change: large per match, small per team | Done in team matches, event match cards, and the predictor. **Needs the add-on** for real data |
| Predictor: Elo change, score estimate | Done. Elo change uses the same formula and constants as `recf_elo.py`; score = each alliance's OPR blended with the other side's DPR |
| Confidence as Low / Medium / High | Done |
| Similar teams in region; based on the four rating parts | Done. Two lists, matched on Elo, TrueSkill, CCWM and Solo parts, shows "% alike" |
| Predictor win range on the bar | Done. Hatched band covers the Elo and TrueSkill answers, widened by 10 / 6 / 3 points for Low / Medium / High confidence |
| Tooltips running off screen | Fixed. Root cause: they were drawn inside table headers, which clip and never wrap. Now drawn on the page, wrapped, kept on screen |
| Build-time tooltip cut off | Fixed. Opens above the footer; all tooltips flip when there is no room |
| Rounded corners clipped (All/HS/MS) | Fixed. Same fix applied to the predictor bar |
| Solo sort by coding / driving | Done. Click Coding, Driving, Combined, Team or Region. Official rank stays fixed |
| Playoff bracket, any size | Done. See below |
| Info icons unformatted in Ratings | Fixed (a header style rule was overriding them) |
| Cloudflare Pages, hourly, GitHub project | Done, see section 3 |
| Rebrand to RECF Scouting | Done everywhere (name, title, share card, docs). One constant changes it |

**Bracket.** It does not assume a size. Alliances keep the same teams round to round, so it traces each alliance back to the match it won; an alliance with no earlier match is drawn as a dashed **Bye** card. Tested at 16, 12, 10, 8, 6 and 4 alliances, best-of-3 finals, and unfinished brackets. Appears as a **Playoffs** tab only when playoff matches exist.

## 3. Deployment: please read

- **The GitHub Actions file did not come through.** I was only sent the data repo's README, not `update-data.yml`. I followed the README. The one thing I need you to check is in `data-repo-addon/README.md` step 3: its commit step must stage `out/v1`, not just the two CSVs.
- The README said Vercel; you said Cloudflare Pages, so I followed you. Setup steps (project name, API token, two secrets) are in the main README. Do not also connect the repo through Cloudflare's Git integration.
- **The site does not need redeploying when data changes**, as the README specified. The hourly workflow exists as you asked, but it skips the deploy when the data commit was already deployed. You can delete the `schedule:` lines and lose nothing.
- Never run against the real raw GitHub URL from my environment (no access). Everything was tested against local copies of backend-format files.

## 4. Things to know

- **A loss can gain Elo.** Your Elo credits by margin, so a narrow loss as a big underdog can beat expectation. I saw +2.8 on a loss. It is correct, but users may ask.
- **Repo growth.** `recf_elo.py` stamps `generatedAt` into every JSON file, so ~1,700 files change every hour. Details and a fix are in the add-on README.
- Event standings use the RECF's official rankings now (WP, AP, SP); the derived order is only a fallback.
- `team_stats` (per-event OPR/DPR/CCWM) comes from the backend, so the event Teams tab fills in.
- The add-on's tests pass on synthetic data, not the live RECF API. The site is untested on a real phone and on the live GitHub raw URL.

## 5. Not built

Regions page (`regions.json` is published but unused), Movers, custom themes, share card image, PWA, alliance finder, TrueSkill per match (history has TrueSkill per event only).

## 6. Verified

31 unit tests (bracket shapes, similar teams, predictor, Elo K), 7 Python tests on real `publish_json` output, type-check clean, no console errors, JSON mode and CSV-fallback mode both load, both bracket shapes render, 2-division events, upcoming events, 99 KB gzipped JS.


---

# Round 3 changes

| Request | What I did |
| --- | --- |
| Ratings headers cut off | Columns now widen to fit their label as it changes with the sort ("Team Rating rank" and so on), and headers wrap onto a second line if the screen is tight. Checked for clipping across every sort at 1360 and 1000 px |
| "Scheduled" chip spilling out of the match bubble | Bubble's label column widened, chip shrunk. Checked on desktop and a 390 px phone |
| Event standings | Rebuilt from the matches, as you described. **WP** = (2 x wins + ties) / matches, **SP** = average losing score in the team's matches, ordered by WP then SP, ranked within each division. Adds CCWM, OPR, DPR at the event and the team's total Elo gain or loss there (playoffs included). **AP is not shown** since it is not available. A note under the table says the standings are not official. Official `rankings` from the backend are no longer used |
| Upcoming events and matches on a team page | New "Upcoming" card on the Overview: events the team is registered for (current or upcoming) and its scheduled matches, each with a Predict button. The Matches tab now splits "Upcoming matches" from "Played matches" |

Things to know:
- Qualification matches only drive WP and SP. Surrogate matches do not count for the surrogate team.
- The Elo column in standings only appears once `add_elo_deltas.py` is installed.
- A team with no match history yet has no profile page, so it cannot show upcoming events.
- Standings math has 8 new unit tests (hand-calculated cases, tiebreaks, surrogates, divisions). Upcoming-events patch has a new Python test. Totals: 39 site tests, 8 Python tests.
