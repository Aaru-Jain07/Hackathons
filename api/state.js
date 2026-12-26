// Shared team storage. Keys and the team code stay on the server and are never sent to the browser.
// GET  -> { state: 'on' | 'off' | 'none' | 'bad' | 'slow', rev, data, version }
// PUT  -> { path: 'picks/<event>' | 'own/<event>', value: object | null }
import { createHash, timingSafeEqual } from 'node:crypto';

const E = process.env, KEY = 'hackboard:data', REV = 'hackboard:rev';
// Vercel can add a prefix to the names, so match on how they end.
const find = (...ends) => { for (const e of ends) { const k = Object.keys(E).find(k => k === e && E[k]) || Object.keys(E).find(k => k.endsWith('_' + e) && E[k]); if (k) return E[k].trim(); } };
const conf = () => ({ url: find('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL'), token: find('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN'), team: (E.TEAM_CODE || '').trim() });
const hash = s => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));

async function redis(...cmds) {
  const { url, token } = conf();
  const r = await fetch(url + '/multi-exec', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('store ' + r.status);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}

const unpack = flat => {
  const data = { picks: {}, own: {} };
  for (let i = 0; i < (flat || []).length; i += 2) { const [c, id] = flat[i].split('/'); try { data[c][id] = JSON.parse(flat[i + 1]); } catch { /* skip a broken row */ } }
  return data;
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const version = E.VERCEL_GIT_COMMIT_SHA || 'local', out = (n, o) => res.status(n).json({ version, ...o });
  if (!['GET', 'PUT'].includes(req.method)) return out(405, { error: 'Use GET or PUT' });
  const c = conf(), missing = [!c.url && 'KV_REST_API_URL', !c.token && 'KV_REST_API_TOKEN', !c.team && 'TEAM_CODE'].filter(Boolean);
  const fail = (n, state, more) => out(req.method === 'GET' ? 200 : n, { state, ...more });
  if (missing.length) return fail(503, 'off', { missing });   // names only, never values
  let code = ''; try { code = decodeURIComponent(req.headers['x-team-code'] || ''); } catch { /* treated as empty */ }
  if (!code) return fail(401, 'none');
  try {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    if (!same(code.trim(), c.team)) {                       // slow down guessing: 20 wrong tries in ten minutes
      const k = 'hackboard:try:' + hash(ip).toString('hex').slice(0, 24);
      const [n] = await redis(['INCR', k], ['EXPIRE', k, 600, 'NX']);
      return fail(n > 20 ? 429 : 401, n > 20 ? 'slow' : 'bad');
    }
    if (req.method === 'GET') {
      const asked = req.query?.rev;
      const [rev] = await redis(['GET', REV]), now = String(rev || 0);
      if (asked === now) return out(200, { state: 'on', rev: now });
      const [flat, r2] = await redis(['HGETALL', KEY], ['GET', REV]);
      return out(200, { state: 'on', rev: String(r2 || 0), data: unpack(flat) });
    }
    const { path, value } = req.body || {};
    if (typeof path !== 'string' || !/^(picks|own)\/[a-z0-9-]{1,40}$/i.test(path)) return out(400, { error: 'Bad path' });
    if (value !== null && (typeof value !== 'object' || Array.isArray(value))) return out(400, { error: 'Bad value' });
    if (value === null) { await redis(['HDEL', KEY, path], ['INCR', REV]); return out(200, { ok: true }); }
    const text = JSON.stringify(value);
    if (Buffer.byteLength(text) > 20000) return out(413, { error: 'Too long' });
    const [count, exists] = await redis(['HLEN', KEY], ['HEXISTS', KEY, path]);
    if (count >= 600 && !exists) return out(507, { error: 'The board is full' });
    await redis(['HSET', KEY, path, text], ['INCR', REV]);
    return out(200, { ok: true });
  } catch (e) { console.error(e.message); return out(503, { state: 'down' }); }
}
