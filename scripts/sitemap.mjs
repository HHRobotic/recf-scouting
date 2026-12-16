// Adds every team and event page to the sitemap at build time. Keeps the existing file if the data cannot be read.
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = 'https://raw.githubusercontent.com/HHRobotic/recf-scout-data/main/out/v1';
const SITE = 'https://scout.cozmotic.com';
const get = async (name) => {
  const res = await fetch(`${DATA}/${name}.json`);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const body = await res.json();
  return Array.isArray(body) ? body : body[name];
};

try {
  const [teams, events] = await Promise.all([get('teams'), get('events')]);
  const paths = [...teams.map((t) => `/team/${encodeURIComponent(t.team)}`), ...events.filter((e) => !e.is_test).map((e) => `/event/${e.id}`)];
  const file = 'public/sitemap.xml';
  const base = readFileSync(file, 'utf8').replace(/\s*<url>\s*<loc>[^<]*\/(team|event)\/[\s\S]*?<\/url>/g, '');
  writeFileSync(file, base.replace('</urlset>', paths.map((p) => `  <url><loc>${SITE}${p}</loc></url>\n`).join('') + '</urlset>'));
  console.log(`sitemap: added ${paths.length} pages`);
} catch (err) {
  console.warn(`sitemap: left unchanged (${err.message})`);
}
