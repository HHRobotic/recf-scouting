import { normCode, type Core } from './derive';
import { backtestMatches, blendWithEvent, trackerFor, projectScore, type FormTracker, type MatchCall } from './eventModel';
import { predict } from './predict';
import type { EventDetail, Team } from './types';

export interface Projection {
  redWin: number; // 0 to 100
  blueWin: number;
  redScore: number | null;
  blueScore: number | null;
  confidence: 'Low' | 'Medium' | 'High';
  /** How much of the win chance comes from how the teams have done at this event (0 to 0.75). */
  eventWeight: number;
}

const trackers = new WeakMap<EventDetail, FormTracker>();
/** Event results so far, built once per loaded event file. */
export const eventTracker = (ev: EventDetail) => { if (!trackers.has(ev)) trackers.set(ev, trackerFor(ev.matchList)); return trackers.get(ev)!; };

/**
 * Win chance and rough score for a match that has not been played. Null when any team has no rating yet.
 * Given the event, results at that event count for more and more as matches are played there: a team can be far better or worse
 * this weekend than its season rating says. The score guess uses the event's own OPR and DPR in the same proportion.
 */
export function projectMatch(core: Core, red: string[], blue: string[], ev?: EventDetail | null): Projection | null {
  const R = red.map((c) => core.byCode.get(normCode(c))), B = blue.map((c) => core.byCode.get(normCode(c)));
  if (!R.length || !B.length || R.some((t) => !t) || B.some((t) => !t)) return null;
  const rs = R as Team[], bs = B as Team[];
  const p = predict(rs, bs);
  if (!p) return null;
  const blend = ev ? blendWithEvent(p.red, red, blue, eventTracker(ev)) : null;
  const redWin = Math.round((blend ? blend.p : p.red) * 100);
  let score = p.score;
  if (ev) {
    const done = ev.matchList.filter((m) => m.red.score != null && m.blue.score != null && m.red.score + m.blue.score > 0);
    score = projectScore(redWin / 100, done.length ? done.reduce((a, m) => a + m.red.score! + m.blue.score!, 0) / done.length : undefined);
  }
  return { redWin, blueWin: 100 - redWin, redScore: score ? Math.round(score.red) : null, blueScore: score ? Math.round(score.blue) : null, confidence: p.confidence, eventWeight: blend?.weight ?? 0 };
}

const callCache = new WeakMap<EventDetail, Map<string, MatchCall>>();
/** The model's pre-match call for each played match of an event, by match id. Built once per loaded event file. */
export function callsByMatch(ev: EventDetail): Map<string, MatchCall> {
  if (!callCache.has(ev)) callCache.set(ev, new Map(backtestMatches(ev).map((c) => [c.id, c])));
  return callCache.get(ev)!;
}
