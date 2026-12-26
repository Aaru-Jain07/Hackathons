import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import handler from '../api/state.js';

const kv = {}, h = {}; let srv;
const run = ([c, k, a, b]) => c === 'GET' ? kv[k] ?? null : c === 'INCR' ? (kv[k] = String(+(kv[k] || 0) + 1), +kv[k]) : c === 'EXPIRE' ? 1
  : c === 'HSET' ? (h[a] = b, 1) : c === 'HDEL' ? (delete h[a], 1) : c === 'HLEN' ? Object.keys(h).length : c === 'HEXISTS' ? +(a in h) : Object.entries(h).flat();
before(async () => {
  srv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', () => s.end(JSON.stringify(JSON.parse(t).map(x => ({ result: run(x) }))))); });
  await new Promise(r => srv.listen(0, r));
});
after(() => srv.close());
const on = () => Object.assign(process.env, { KV_REST_API_URL: 'http://127.0.0.1:' + srv.address().port, KV_REST_API_TOKEN: 't', TEAM_CODE: 'नमस्ते team' });
const call = async (method, { code = '', body, rev, ip = '1.1.1.1' } = {}) => {
  let n, o; const res = { setHeader() {}, status(x) { n = x; return this; }, json(x) { o = x; } };
  await handler({ method, headers: { 'x-team-code': encodeURIComponent(code), 'x-forwarded-for': ip }, query: { rev }, body }, res); return [n, o];
};
const C = 'नमस्ते team';

test('off until the store and the code are set', async () => { assert.equal((await call('GET'))[1].state, 'off'); assert.equal((await call('PUT'))[0], 503); });
test('names what is missing, and accepts prefixed names', async () => {
  assert.deepEqual((await call('GET'))[1].missing, ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'TEAM_CODE']);
  on(); process.env.STORAGE_KV_REST_API_URL = process.env.KV_REST_API_URL; delete process.env.KV_REST_API_URL;
  assert.equal((await call('GET', { code: C }))[1].state, 'on'); delete process.env.STORAGE_KV_REST_API_URL;
});
test('nothing is readable or writable without the right code', async () => {
  on(); assert.equal((await call('GET'))[1].state, 'none');
  const [, bad] = await call('GET', { code: 'x' }); assert.equal(bad.state, 'bad'); assert.equal(bad.data, undefined);
  assert.equal((await call('PUT', { code: 'x', body: { path: 'picks/ey', value: {} } }))[0], 401); assert.equal(Object.keys(h).length, 0);
});
test('one person saves, another sees it, and a delete goes through', async () => {
  on(); await call('PUT', { code: C, body: { path: 'picks/ey', value: { s: 'in', note: 'hi' } } });
  const [, g] = await call('GET', { code: C, ip: '2.2.2.2' }); assert.deepEqual(g.data.picks.ey, { s: 'in', note: 'hi' });
  assert.equal((await call('GET', { code: C, rev: g.rev }))[1].data, undefined);
  await call('PUT', { code: C, body: { path: 'picks/ey', value: null } });
  assert.deepEqual((await call('GET', { code: C, rev: g.rev }))[1].data.picks, {});
});
test('bad paths and oversized notes are refused', async () => {
  on(); for (const path of ['x/y', 'picks/../a', 'picks/__proto__', 'own/']) assert.equal((await call('PUT', { code: C, body: { path, value: {} } }))[0], 400);
  assert.equal((await call('PUT', { code: C, body: { path: 'picks/ey', value: { note: 'a'.repeat(21000) } } }))[0], 413);
});
test('guessing the code is slowed down', async () => { on(); let r; for (let i = 0; i < 22; i++) r = await call('GET', { code: 'no', ip: '9.9.9.9' }); assert.equal(r[1].state, 'slow'); });
