// Adds newly found hackathons to events.json. Used by the daily search, and it works by hand too.
//   node tools/add.mjs found.json     check and add
//   node tools/add.mjs --list         names, dates and links already on the board
// found.json = { "events": [ ... ], "updates": { "<id>": { "dl": "...", "why": "..." } } }. The format is in README.md.
import { readFileSync, writeFileSync } from 'node:fs';
const FILE = new URL('../events.json', import.meta.url), PAGE = new URL('../index.html', import.meta.url);
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const inPage = html => { const s = html.indexOf('const E=['), e = html.indexOf('\n];', s); return Function('return ' + html.slice(s + 8, e + 2))(); };
const norm = s => String(s).toLowerCase().replace(/\b(19|20)\d\d\b|'\d\d\b|\b(national|level|hackathon|the|international|edition)\b|[^a-z0-9]/g, '');
const link = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, ''); } catch { return ''; } };
const day = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const moment = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(s) && day(s.slice(0, 10));
const TEXT = { n: 80, c: 80, dt: 40, fx: 80, p: 60, f: 60, t: 40, y: 240, z: 160, g: 160 };
const stagesOk = m => Array.isArray(m) && m.length <= 12 && m.every(x => Array.isArray(x) && typeof x[0] === 'string' && x[0].length <= 80 && day(x[1]) && (x[2] == null || (day(x[2]) && x[2] >= x[1])));

export function problem(e, known, now = today()) {
  if (!e || typeof e !== 'object') return 'not an event';
  if (!/^[a-z0-9-]{2,40}$/.test(e.id || '')) return 'id must be 2 to 40 small letters, digits or dashes';
  for (const k of ['n', 'c', 'dt', 'p', 'f', 't', 'y']) if (typeof e[k] !== 'string' || !e[k].trim()) return `"${k}" is missing`;
  for (const k in TEXT) if (e[k] != null && (typeof e[k] !== 'string' || e[k].length > TEXT[k])) return `"${k}" is too long or not text`;
  if (!['near', 'online', 'far'].includes(e.w)) return '"w" must be near, online or far';
  if (typeof e.pv !== 'number' || !(e.pv >= 0)) return '"pv" must be the prize in rupees as a number, or 0';
  if (!/^https:\/\//.test(e.u || '') || !link(e.u)) return 'link must start with https://';
  if (!moment(e.dl)) return 'deadline must look like 2027-01-15T23:59';
  if (e.dl.slice(0, 10) < now) return 'deadline has passed';
  if ((e.a == null) !== (e.b == null)) return 'give both final dates, or neither';
  if (e.a != null && (!day(e.a) || !day(e.b) || e.b < e.a)) return 'final dates are wrong';
  if (e.b != null && e.b < e.dl.slice(0, 10)) return 'the final ends before the deadline';
  if (e.m != null && !stagesOk(e.m)) return '"m" stages are wrong';
  if (e.k != null && !(Array.isArray(e.k) && e.k.length <= 12 && e.k.every(x => typeof x === 'string' && x.length <= 100))) return '"k" checklist is wrong';
  const twin = known.find(o => o.id === e.id || norm(o.n) === norm(e.n) || (link(o.u).length > 12 && link(o.u).includes('/') && link(o.u) === link(e.u)));
  return twin ? `already on the board as "${twin.n}"` : '';
}

const KEEP = ['id', 'n', 'c', 'w', 'dl', 'dt', 'a', 'b', 'fx', 'p', 'pv', 'f', 't', 'y', 'u', 'm', 'k', 'z', 'g'], CHANGE = ['dl', 'dt', 'a', 'b', 'fx', 'p', 'pv', 'f', 't', 'u'];
export function merge(data, found, page, now = today()) {
  const added = [], refused = [], changed = [], events = data.events.filter(e => (e.b || e.dl.slice(0, 10)) >= now), updates = { ...data.updates };   // finished events leave by themselves
  for (const e of (found.events || []).slice(0, 15)) { const why = problem(e, [...page, ...events], now); if (why) refused.push(`${e?.n || e?.id || '?'}: ${why}`); else { events.push({ ...Object.fromEntries(KEEP.filter(k => e[k] != null).map(k => [k, e[k]])), added: now }); added.push(e.n); } }
  for (const [id, u] of Object.entries(found.updates || {})) {
    const own = events.find(e => e.id === id), old = own || page.find(e => e.id === id), c = Object.fromEntries(CHANGE.filter(k => u?.[k] != null).map(k => [k, u[k]])), next = { ...old, ...updates[id], ...c };
    const bad = !old ? 'no such event' : !Object.keys(c).length ? 'nothing to change' : typeof u.why !== 'string' || !u.why.trim() ? 'say why, with the source' : c.dl && !moment(c.dl) ? 'deadline must look like 2027-01-15T23:59' : (next.a && (!day(next.a) || !day(next.b) || next.b < next.a)) ? 'final dates are wrong' : c.u && !/^https:\/\//.test(c.u) ? 'link must start with https://' : Object.keys(c).some(k => TEXT[k] && (typeof c[k] !== 'string' || c[k].length > TEXT[k])) ? 'text is too long' : '';
    if (bad) { refused.push(`${id}: ${bad}`); continue; }
    if (own) Object.assign(own, c); else updates[id] = { ...updates[id], ...c };
    changed.push(`${old.n}: ${u.why}`);
  }
  return { data: { checked: now, events, updates }, added, changed, refused };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop()) && process.argv[2]) {
  const page = inPage(readFileSync(PAGE, 'utf8')), data = JSON.parse(readFileSync(FILE, 'utf8'));
  if (process.argv[2] === '--list') for (const e of [...page, ...data.events]) { const x = { ...e, ...data.updates[e.id] }; console.log([x.id, x.n, x.dl || 'no date', x.a ? `${x.a} to ${x.b}` : '', x.u].join(' | ')); }
  else {
    const r = merge(data, JSON.parse(readFileSync(process.argv[2], 'utf8')), page);
    writeFileSync(FILE, JSON.stringify(r.data, null, 1) + '\n');
    console.log(`Added ${r.added.length}, changed ${r.changed.length}, refused ${r.refused.length}`); r.added.forEach(x => console.log('+ ' + x)); r.changed.forEach(x => console.log('~ ' + x)); r.refused.forEach(x => console.log('- ' + x));
  }
}
