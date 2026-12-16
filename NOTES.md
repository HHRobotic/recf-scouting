- Backend: keep 10-minute updates with as few RECF API calls as possible (results appear only after an event ends, so do not refetch finished or far-off events).
- No clear RECF API terms were found; say so in the data README.
- Model test (train on earlier dates): Elo alone 62-64% correct, Elo + record + experience 65-68%. Used only in the qualification forecast so far.

## Model (src/data/model.ts)
- Test on later dates: 7 inputs 67-71% correct, Elo alone 62-64%. Test windows overlap.
- Used by the Predict tab, unplayed-match projections and the qualification forecast.
- Finished-match look-back still uses Elo plus event results, because current team stats would include the result.
- Forecast backtest, 55 events: rank correlation 0.27, mean place error 7.4 (29 teams), 1.6 of top 4. Fixed text in Placement.tsx.
- Untried inputs: recent form, strength of opponents, per-event TrueSkill.

User wants regions as close to comparable as possible. Warnings are now softened to "less certain".
