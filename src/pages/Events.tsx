import { EventLevel } from '../components/EventLevel';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SITE_NAME } from '../config/constants';
import { COPY } from '../config/copy';
import { DateRangePicker, type Range } from '../components/DateRangePicker';
import { RegionSelect, SearchInput } from '../components/Filters';
import { EmptyState, ErrorState, Segmented, TableSkeleton } from '../components/ui';
import { useData, useResource } from '../data/DataContext';
import { loadEvents } from '../data/load';
import type { EventInfo, EventUiStatus } from '../data/types';
import { fmtRange, nf } from '../lib/format';
import { useIsMobile, useParams2, useTitle } from '../lib/hooks';
import { FreshnessBadge } from '../components/Layout';

export const statusChip = (e: EventInfo) => <span className={`chip ${e.ui === 'current' ? 'ok' : e.ui === 'upcoming' ? 'on' : ''}`}>{e.ui === 'current' ? 'Current' : e.ui === 'upcoming' ? 'Upcoming' : 'Past'}</span>;

const group = (s: EventUiStatus) => (s === 'current' ? 0 : s === 'upcoming' ? 1 : 2);
/** Current first, upcoming soonest first, past newest first. */
export function sortEvents(list: EventInfo[]) {
  return [...list].sort((a, b) => group(a.ui) - group(b.ui) || (a.ui === 'past' ? -1 : 1) * ((a.start ?? '').localeCompare(b.start ?? '')));
}
const days = (e: EventInfo) => {
  const out: string[] = [];
  if (!e.start) return out;
  const s = new Date(e.start.slice(0, 10) + 'T00:00:00Z'), end = new Date((e.end ?? e.start).slice(0, 10) + 'T00:00:00Z');
  for (let d = s, n = 0; d <= end && n < 14; d = new Date(d.getTime() + 864e5), n++) out.push(d.toISOString().slice(0, 10));
  return out;
};

export function Events() {
  useTitle('RECF Achieve Events | RECF Scouting', 'RECF Achieve events with team lists, standings, match results, and playoff brackets.');
  const { status, error, retry, meta } = useData();
  const res = useResource(loadEvents, [meta?.version]);
  const { get, set } = useParams2();
  const nav = useNavigate();
  const mobile = useIsMobile();
  const q = get('q') ?? '', st = (get('status') ?? '') as '' | EventUiStatus, region = get('region') ?? '', showAll = get('all') === '1';
  const range: Range | null = get('from') ? { start: get('from')!, end: get('to') ?? get('from')! } : null;
  const all = res.data ?? [];
  const regions = useMemo(() => { const m = new Map<string, number>(); all.forEach((e) => e.region && m.set(e.region, (m.get(e.region) ?? 0) + 1)); return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)); }, [all]);
  const eventDays = useMemo(() => new Set(all.flatMap(days)), [all]);
  const rows = useMemo(() => sortEvents(all.filter((e) =>
    (showAll || (!e.isTest && e.hasData)) && (!st || e.ui === st) && (!region || e.region === region) &&
    (!q || e.name.toLowerCase().includes(q.toLowerCase()) || (e.city ?? '').toLowerCase().includes(q.toLowerCase())) &&
    (!range || (e.start != null && e.start.slice(0, 10) <= range.end && (e.end ?? e.start).slice(0, 10) >= range.start)))), [all, showAll, st, region, q, range?.start, range?.end]); // eslint-disable-line

  if (status === 'error') return <ErrorState onRetry={retry} detail={error} />;
  if (res.loading && !res.data) return <TableSkeleton />;
  if (res.error) return <ErrorState onRetry={res.retry} />;
  if (!res.data) return <><div className="page-head"><h1>{COPY.eventsTitle}</h1></div><EmptyState>{COPY.emptyEvents}</EmptyState></>;
  const reset = () => set({ q: null, status: null, region: null, from: null, to: null, all: null });

  return (
    <>
      <div className="page-head"><div><h1>{COPY.eventsTitle}</h1><p>{COPY.eventsHeaderNote}</p></div><div className="row"><span className="muted">{nf(rows.length)} events</span><FreshnessBadge /></div></div>
      <div className="filters">
        <SearchInput value={q} onChange={(v) => set({ q: v || null })} placeholder="Search events" label="Search events" />
        <Segmented label="Status" value={st} onChange={(v) => set({ status: v || null })} options={[{ value: '', label: 'All' }, { value: 'current', label: 'Current' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
        <RegionSelect value={region} regions={regions} onChange={(v) => set({ region: v || null })} />
        <DateRangePicker value={range} eventDays={eventDays} onChange={(r) => set({ from: r?.start ?? null, to: r && r.end !== r.start ? r.end : null })} />
        <label className="check"><input type="checkbox" checked={showAll} onChange={(e) => set({ all: e.target.checked ? '1' : null })} /> Show all events</label>
        <button className="btn ghost" onClick={reset}>Reset filters</button>
      </div>
      {!rows.length ? <EmptyState action={<button className="btn primary" onClick={reset}>Reset filters</button>}>{COPY.emptyEventsFiltered}</EmptyState> : (
        mobile ? (
          <div className="tcards">{rows.map((e) => (
            <div key={e.id} className="tcard">
              <div className="tcard-top"><Link to={`/event/${e.id}`} className="teamlink" style={{ flex: 1, minWidth: 0 }}><b>{e.name}</b></Link>{statusChip(e)}</div>
              <div className="muted" style={{ marginTop: 4 }}>{fmtRange(e.start, e.end)}</div>
              <div className="muted">{[[e.city, e.country].filter(Boolean).join(', '), e.region].filter(Boolean).join(' \u00B7 ') || '\u2014'}</div>
              <div className="tcard-stats"><span>Teams <b>{e.teams || '\u2014'}</b></span><span>Matches <b>{e.matches || '\u2014'}</b></span><span>Comp. level <b><EventLevel id={e.id} /></b></span></div>
            </div>))}</div>
        ) : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Date</th><th>Event</th><th>Location</th><th>Region</th><th className="r">Teams</th><th className="r">Matches</th><th className="r">Comp. level</th><th>Status</th></tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={e.id} className="click" onClick={() => nav(`/event/${e.id}`)}>
              <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtRange(e.start, e.end)}</td>
              <td><Link to={`/event/${e.id}`} className="teamlink" onClick={(ev) => ev.stopPropagation()}><b>{e.name}</b></Link></td>
              <td className="muted">{[e.city, e.country].filter(Boolean).join(', ') || '\u2014'}</td><td className="muted">{e.region ?? '\u2014'}</td>
              <td className="r num">{e.teams || '\u2014'}</td><td className="r num">{e.matches || '\u2014'}</td><td className="r"><EventLevel id={e.id} /></td><td>{statusChip(e)}</td></tr>))}
          </tbody></table></div>
        )
      )}
    </>
  );
}
