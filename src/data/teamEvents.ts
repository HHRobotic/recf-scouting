// Event files for the events a team played in. One load serves two features:
//  1. the Elo change of partners and opponents next to each match (team files only carry the team's own change)
//  2. the team's average qualification ranking, as a "top n%" of the teams at each event
import { useResource } from './DataContext';
import { loadEvent } from './load';
import { computeStandings } from './standings';
import type { EventDetail, Team, TeamDetail } from './types';

const MAX_EVENTS = 14; // most recent first, so a profile never fires an unbounded number of requests

export function useTeamEventFiles(detail: TeamDetail | null, version: string) {
  const ids = detail ? [...detail.events].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? '')).slice(0, MAX_EVENTS).map((e) => e.eventId) : [];
  const loader = ids.length
    ? async () => {
        const files = await Promise.all(ids.map((id) => loadEvent(id).catch(() => null)));
        return new Map(files.flatMap((f) => (f ? [[f.id, f] as const] : [])));
      }
    : null;
  return useResource(loader, [ids.join(), version]);
}

type TeamMatch = TeamDetail['matches'][number];

/** This match as the event file has it (alliances in display order, captain first), found by round, slot, match number and the four teams. */
export function findEventMatch(m: TeamMatch, team: string, files: Map<string, EventDetail> | null) {
  const ev = files?.get(m.eventId);
  if (!ev) return null;
  const codes = new Set([team, ...m.partners, ...m.opponents]);
  return ev.matchList.find((x) => x.round === (m.round ?? x.round) && x.instance === m.instance && x.matchnum === m.matchnum
    && [...x.red.teams, ...x.blue.teams].length === codes.size && [...x.red.teams, ...x.blue.teams].every((t) => codes.has(t.code))) ?? null;
}

/** Elo change of every team in a match, taken from the event file's copy of it. Falls back to what the team file has. */
export function matchDeltas(m: TeamMatch, team: string, files: Map<string, EventDetail> | null): Record<string, number> {
  if (Object.keys(m.deltas).length) return m.deltas;
  const hit = findEventMatch(m, team, files);
  if (!hit) return m.eloDelta != null ? { [team]: m.eloDelta } : {};
  const out: Record<string, number> = {};
  for (const t of [...hit.red.teams, ...hit.blue.teams]) if (t.eloDelta != null) out[t.code] = t.eloDelta;
  return out;
}

/**
 * The two alliances of a match in display order: yours first, then the opponents, each captain first.
 * The team file lists only the partner and opponents, so the event file supplies the real order when it has loaded.
 */
export function alliancesOf(m: TeamMatch, team: string, files: Map<string, EventDetail> | null): { mine: string[]; theirs: string[] } {
  const hit = findEventMatch(m, team, files);
  if (hit) {
    const mineSide = hit.red.teams.some((t) => t.code === team) ? hit.red : hit.blue;
    const other = mineSide === hit.red ? hit.blue : hit.red;
    return { mine: mineSide.teams.map((t) => t.code), theirs: other.teams.map((t) => t.code) };
  }
  return { mine: [team, ...m.partners], theirs: [...m.opponents].reverse() };
}

/**
 * Average qualification standing as a share of the field: 1st of 40 is the top 2.5%, 10th of 40 the top 25%.
 * Uses the official rank when the event has one (otherwise the standings worked out from matches), averaged over every event where the team has qualification results.
 */
export function avgQualificationPercent(team: Team, files: Map<string, EventDetail> | null): { percent: number; events: number } | null {
  if (!files) return null;
  const shares: number[] = [];
  for (const ev of files.values()) {
    const rows = computeStandings(ev);
    const mine = rows.find((r) => r.team === team.team);
    if (!mine) continue;
    if (mine.of > 0) shares.push(Math.min(1, mine.rank / mine.of));
  }
  if (!shares.length) return null;
  const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
  return { percent: Math.max(1, Math.round(mean * 100)), events: shares.length };
}
