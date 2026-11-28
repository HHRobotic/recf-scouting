// Which current or upcoming events is this team registered for?
// The data repo can supply the answer in the team's file (upcoming_events). If it does not, work it out by
// opening the nearby upcoming event files, which list their registered teams. Capped so a profile never fires dozens of requests.
import { useData, useResource } from './DataContext';
import { loadEvent, loadEvents } from './load';
import type { Team, TeamDetail, UpcomingEvent } from './types';

const MAX_EVENT_FILES = 12;

export function useUpcomingEvents(team: Team | null, detail: TeamDetail | null, detailLoading: boolean) {
  const version = useData().meta?.version;
  const provided = detail?.upcomingEvents ?? null;
  const loader = team && !detailLoading && provided == null
    ? async (): Promise<UpcomingEvent[]> => {
        const all = (await loadEvents()) ?? [];
        const near = all
          .filter((e) => e.ui !== 'past' && !e.isTest && (!e.region || !team.region || e.region === team.region))
          .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
          .slice(0, MAX_EVENT_FILES);
        const files = await Promise.all(near.map((e) => loadEvent(e.id).catch(() => null)));
        return files.flatMap((f) => {
          if (!f) return [];
          const here = f.registered.some((t) => t.code === team.team) || f.matchList.some((m) => [...m.red.teams, ...m.blue.teams].some((t) => t.code === team.team));
          return here ? [{ eventId: f.id, name: f.name, start: f.start, end: f.end, city: f.city, region: f.region, live: f.live }] : [];
        });
      }
    : null;
  const found = useResource(loader, [team?.team, detailLoading, provided == null, version]);
  return { events: provided ?? found.data ?? [], loading: provided == null && (detailLoading || found.loading) };
}
