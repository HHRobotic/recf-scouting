export const nf = (v: number | null | undefined, digits = 0) =>
  v == null ? '\u2014' : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (v: number | null | undefined) => (v == null ? '\u2014' : `${Math.round(v * 100)}%`);
export const record = (w: number, l: number, t: number) => `${w}-${l}-${t}`;

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  return `${d} days ago`;
}

/** A match time. Estimated times get a leading ~ so nobody mistakes them for the posted schedule. */
export const fmtMatchTime = (iso: string | null, estimated: boolean, dateToo = true) => {
  if (!iso) return '';
  const d = new Date(iso);
  const t = dateToo ? d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${estimated ? '~' : ''}${t}`;
};
export const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const dOpts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
export function fmtRange(start: string | null, end: string | null): string {
  if (!start) return '';
  const s = new Date(start), e = end ? new Date(end) : s;
  const a = s.toLocaleDateString('en-US', { ...dOpts, timeZone: 'UTC' });
  const b = e.toLocaleDateString('en-US', { ...dOpts, timeZone: 'UTC' });
  const yr = s.getUTCFullYear();
  return a === b ? `${a}, ${yr}` : `${a} \u2013 ${b}, ${yr}`;
}
export const dayKey = (iso: string) => iso.slice(0, 10);

export function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function downloadCsv(filename: string, header: string[], rows: unknown[][]) {
  const body = [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
