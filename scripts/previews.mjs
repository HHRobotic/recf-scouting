// Writes one small HTML file per team and event after the build, so shared links show their own preview.
// Cloudflare Pages serves dist/team/123A.html at /team/123A. No Functions are involved.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const DATA = 'https://raw.githubusercontent.com/HHRobotic/recf-scout-data/main/out/v1';
const SITE = 'https://scout.cozmotic.com';
const get = async (name) => {
  const res = await fetch(`${DATA}/${name}.json`);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const body = await res.json();
  return Array.isArray(body) ? body : body[name];
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const asOf = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });

function page(html, path, title, description) {
  const values = { description, 'og:title': title, 'og:description': description, 'og:url': SITE + path, 'twitter:title': title, 'twitter:description': description };
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/(<meta\s+(?:name|property)="([^"]+)"\s+content=")[^"]*/g, (all, start, key) => (key in values ? start + esc(values[key]) : all))
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*/, (all, start) => start + SITE + path);
}

try {
  const [teams, events] = await Promise.all([get('teams'), get('events')]);
  const levels = await (await fetch(`${DATA}/team_levels.json`)).json().catch(() => ({}));
  const html = readFileSync('dist/index.html', 'utf8');
  mkdirSync('dist/team', { recursive: true });
  mkdirSync('dist/event', { recursive: true });
  let count = 0;
  const write = (kind, id, title, text) => {
    if (!/^[\w-]+$/.test(String(id))) return;
    writeFileSync(`dist/${kind}/${id}.html`, page(html, `/${kind}/${id}`, title, text));
    count++;
  };
  for (const t of teams) {
    const facts = [t.region, t.value != null && `Team rating ${Math.max(0, Math.min(100, Math.round(t.value + ((levels[t.team] ?? 50) - 50) * 0.15)))}`, t.wins != null && `Record ${t.wins}-${t.losses}-${t.ties}`].filter(Boolean).join('. ');
    write('team', t.team, `${t.team}${t.name ? ` ${t.name}` : ''} | RECF Achieve Team`, `${facts}. As of ${asOf}.`);
  }
  for (const e of events.filter((e) => !e.is_test)) {
    const place = [e.city, e.region].filter(Boolean).join(', ');
    const facts = [e.start?.slice(0, 10), place, Number(e.teams) > 0 && `${e.teams} teams`].filter(Boolean).join('. ');
    write('event', e.id, `${e.name} | RECF Achieve Event`, `${facts}.`);
  }
  console.log(`previews: wrote ${count} pages`);
} catch (err) {
  console.warn(`previews: skipped (${err.message})`);
}
