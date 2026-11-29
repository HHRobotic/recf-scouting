# Review guide

## Latest round

| Request | What I did |
| --- | --- |
| **Header text cut off (last letters)** | **I could not reproduce this**, and I should be straight about it: in my test browser the old headers did not overflow, even with a wide font forced on. So I rebuilt the header so it cannot happen by design: the last word, the sort arrow and the (i) icon are now one unbreakable unit, widths are measured from the real font in *your* browser (plus a safety margin) instead of estimated, and the grid falls back to sideways scrolling rather than ever squeezing a word. If you still see it, send me a screenshot plus browser, OS and zoom level |
| Info icons part of the column justification | Done, as above: a header's text, arrow and icon are justified together. Checked: the header's right edge and the data's right edge match to the pixel |
| Scouting sheet sorted by team number | Done |
| Cards mode keeps "Sort by" where the column controls are | Done. Same slot, same position, in Ratings and Solo |
| Compact mode: every 4th row cut off and blending in | Almost certainly `content-visibility` on rows (the browser skips painting rows it thinks are off screen). Removed. Checked on the **real 1,235-team data**: no row overflows, rows 2, 6, 10 and so on have the right height and background |
| Cards mode for Solo | Added, with expandable Best / 2nd / 3rd results |
| Phones: cards instead of tables | Ratings and Solo are cards-only on phones (no Table button). Events list, Event standings, Event teams and Watchlist are cards on phones. Compare, Predict and the small tables stay tables, now clean (below) |
| Phone table headers sitting low and cutting off data | A desktop-only sticky offset was applied inside the sideways-scrolling wrapper. Fixed: headers sit at the top. Wider tables scroll sideways at a readable minimum width instead of squishing, and Compare keeps its label column pinned |
| Footer's last line hidden on phones | Footer now clears the bottom bar |
| More room for "RECF Scouting" | Hid the search button on phones (it is a keyboard shortcut; Teams has its own search). The title now has about 10px of slack instead of overflowing |
| Recently viewed names turning into tall 1-3 letter strips | The region and rank text was taking all the width. On phones it now sits on its own line. Checked with the longest real names (including a 40 letter single word): names get 258 to 293 px |

**What I could not verify:** the header cut-off on your machine (above). The compact-row cause is my best diagnosis, not a reproduction.

---

## Read this first: one backend bug

**`estimate_times()` in `recf_elo.py` puts the Round of 16 after the Finals.** It sorts matches by the raw round code, but the codes are not in playing order: Round of 16 is `6`, quarterfinals `3`, semifinals `4`, finals `5`. So every Round of 16 match gets an estimated time later than the final. Because the Elo replay now orders matches by those estimated times, those matches are also **replayed after the playoffs**, so a team's Elo for its R16 result is applied after its QF, SF and final.

I found it when a test I wrote failed on your real backend output. Fix: `tools/estimate_times_fix.patch` (a 3-line change; `patch -p0 < tools/estimate_times_fix.patch`). I proved it on a scratch copy: before the fix the contract test fails exactly on this; after it, all 9 pass.

The website no longer depends on it: a team's matches are ordered by event date, then round, bracket slot and match number, so they show correctly either way. Only the per-match Elo numbers for R16 matches are affected until the backend is fixed.

## What the new backend (`recf_elo_1.py`) changed

| Backend change | Effect on the site |
| --- | --- |
| Per-match Elo in event files (every team) and team files (the team itself) | `add_elo_deltas.py` is **deleted**. Nothing to install. Partners' and opponents' changes in a team's match list are recovered from the event files |
| Every match has an estimated time (`scheduled_est`, `time_estimated`) | Shown with a leading `~` everywhere, in the viewer's time zone |
| **A win never lowers a rating and a loss never raises one** | The predictor follows the same rule. My earlier note that "a loss can gain Elo" is **no longer true** |
| Unchanged files are not rewritten | My earlier repo-growth warning no longer applies |

## Your requests

| Request | Done |
| --- | --- |
| Sort registered teams (default: team number order) | Click any column header; second click reverses. "At this event" column removed |
| No scroll bars | Tables, the Ratings grid and the bracket no longer scroll; tabs wrap instead. Remaining internal scroll areas (menus, dialogs, phone-width tables) draw no bar. The page itself keeps its normal scrollbar |
| Playoffs: several matches in a slot | The card shows "N matches"; click it to list every match with scores and Elo changes. No "best of" wording; a tie is shown as a tie. **Three ties in a row gives the win to the red alliance of the third tie** (if sides swap between games I used whichever alliance was red in that game; say if you meant the original red) |
| Remove empty matches | Any match with no teams on a side is dropped everywhere |
| Bracket columns fill the width | First column on the left edge, last on the right, spread evenly |
| Solo split color in Paper | Lighter driving color, plus a hairline gap between the two parts |
| Ratings: roomier rows, compact is default | "Compact rows" is on by default; turn it off for roomier rows |
| Table / Cards / Export / Reset stay put | They sit in a fixed group on the right in both views. The table-only controls on the left are hidden, not removed, in Cards |
| Data updates every 10 minutes | Docs, copy, stale warning (now 60 min) and polling updated. The hourly deploy schedule is gone |
| Equal column widths | Ratings columns and Compare's team columns are equal. Grade, win%, events, matches and the row/rank columns shrink to fit |
| Ratings shows every column without scrolling | Headers and team names wrap. Fits at 1326 px in Basic, Advanced and All. Narrower than the columns can fit (a phone) it falls back to sideways scrolling |
| Predictor placeholder | Now just "Team number" |
| Compare tab at the top | Added (also on the phone bottom bar) |
| Matches with no time | Every match now has an estimated time from the backend, shown with `~`. Order never depends on it (see the bug above) |
| History chart labels | Wrap onto up to 3 lines, use the space available (full names when there is room), and never run off either edge |
| "Surrogate" becomes asterisks | `*` after the team number. Hover or a screen reader says "Surrogate team" |
| Avg qualification rank in Record and advanced stats | Shown as "Top n%", averaged over the team's events using the same unofficial standings as the event pages |
| Solo Export CSV | Exports the filtered, sorted list including 2nd and 3rd results |
| Hide old unplayed scheduled matches | A scheduled match still unplayed 3 days after its time is hidden (`STALE_UNPLAYED_DAYS`) |
| Faster refresh | See below |

## Faster refresh

Three causes, all fixed: the page only looked every 2 minutes, it then waited for you to click a banner, and it kept looking when you were not. Now it checks every 30 seconds while visible, applies new data by itself, pauses in hidden tabs and checks immediately when you return. Tested: a changed `meta.json` was picked up in 30 seconds. While testing I found my own bug (polling started before the data loaded, so the first wait was 2 minutes) and fixed it.

**What I could not measure:** how quickly `raw.githubusercontent.com` itself shows a new commit. If you still see delays after this, that is the next suspect. The fix would be to publish the data to Cloudflare instead of reading it through raw GitHub (the data workflow uploads `out/` to a second Pages project). Tell me if you want that.

## Things to know

- Average qualification rank and partners' Elo changes need the team's event files, so a profile opens up to 14 small files. They are cached, and only the most recent 14 events are used.
- Upcoming events on a team profile are found by opening up to 12 nearby upcoming event files (the backend's team files do not list them). If the backend adds `upcoming_events` to team files the site uses it automatically.
- The Elo graph plots **raw** Elo (the scale the match changes use). The Elo shown in tables is the adjusted one, and the page says so.
- Not run against the live RECF API or the real GitHub raw URL (no access from my environment). Everything was tested on files produced by your real `publish_json()` from synthetic matches.
- Not built: Regions page, Movers, custom themes, PWA, alliance finder.

## Verified

57 unit tests, 9 backend contract tests (1 fails on your current backend by design: the bug above), type-check clean, no console errors. In a browser: no clipped headers or scroll areas, equal columns, fixed toolbar, bracket flush to both edges, tie rules, empty-match and stale-match filtering, surrogate asterisks, sorting, CSV export, auto-refresh in 30 s, hidden tabs not polling.
