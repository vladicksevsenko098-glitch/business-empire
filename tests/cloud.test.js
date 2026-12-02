import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloud } from '../src/cloud.js';

function mem() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
// Мини-сервер: одна строка сохранения на пользователя, rev-условие как в PATCH ?rev=eq.N
function server() {
  const s = { row: null, calls: [], expires: 3600 };
  s.fetch = async (url, init) => {
    s.calls.push({ url, init }); const u = new URL(url); const body = init.body ? JSON.parse(init.body) : null; const h = init.headers;
    const R = (status, b) => ({ status, json: async () => b });
    if (u.pathname === '/auth/v1/token') {
      if (u.searchParams.get('grant_type') === 'password') return body.password === 'good-pass' ? R(200, { access_token: 'A1', refresh_token: 'R1', expires_in: s.expires, user: { email: body.email } }) : R(400, { error_description: 'Invalid login credentials' });
      return body.refresh_token === 'R1' ? R(200, { access_token: 'A2', refresh_token: 'R2', expires_in: 3600, user: { email: 'a@b.c' } }) : R(400, { error: 'bad' });
    }
    if (u.pathname === '/auth/v1/signup') return R(200, { user: { email: body.email } });
    if (!/^Bearer A\d$/.test(h.Authorization || '')) return R(401, {});
    if (init.method === 'POST') { if (s.row) return R(409, {}); s.row = { data: body.data, rev: 1, updated_at: 'x' }; return R(201, [s.row]); }
    if (init.method === 'PATCH') { const want = Number(u.searchParams.get('rev').replace('eq.', '')); if (!s.row || s.row.rev !== want) return R(200, []); s.row = { ...s.row, data: body.data, rev: body.rev }; return R(200, [s.row]); }
    return R(200, s.row ? [s.row] : []);
  };
  return s;
}

test('облако: вход, пустое облако, первая запись, обновление по ревизии', async () => {
  const sv = server(), c = createCloud({ fetch: sv.fetch, storage: mem() });
  assert.equal((await c.signIn('a@b.c', 'bad')).ok, false);
  assert.equal((await c.signIn('a@b.c', 'good-pass')).ok, true); assert.equal(c.signedIn, true);
  assert.deepEqual(await c.pull(), { ok: true, empty: true });
  const p1 = await c.push('save1', 0); assert.equal(p1.ok, true); assert.equal(p1.rev, 1);
  const p2 = await c.push('save2', 1); assert.equal(p2.ok, true); assert.equal(p2.rev, 2);
  const g = await c.pull(); assert.equal(g.data, 'save2'); assert.equal(g.rev, 2);
});

test('облако: устаревшая ревизия даёт конфликт и ничего не перезаписывает', async () => {
  const sv = server(), c = createCloud({ fetch: sv.fetch, storage: mem() }); await c.signIn('a@b.c', 'good-pass');
  await c.push('v1', 0); await c.push('v2', 1);
  const r = await c.push('stale', 1); assert.equal(r.ok, false); assert.equal(r.reason, 'conflict'); assert.equal(sv.row.data, 'v2');
  assert.equal((await c.push('again-insert', 0)).reason, 'conflict');
});

test('облако: без входа запросы не уходят, сеть и мусор не ломают игру', async () => {
  const sv = server(), c = createCloud({ fetch: sv.fetch, storage: mem() });
  assert.equal((await c.pull()).reason, 'auth'); assert.equal((await c.push('x', 0)).reason, 'auth'); assert.equal(sv.calls.length, 0);
  const off = createCloud({ fetch: async () => { throw new Error('offline'); }, storage: mem() });
  assert.equal((await off.signIn('a@b.c', 'x')).reason, 'network');
  assert.equal((await c.signIn('a@b.c', 'good-pass')).ok, true);
  assert.equal((await c.push('y'.repeat(200000), 0)).reason, 'too_big');
});

test('облако: сессия сохраняется, истёкший токен обновляется, выход очищает', async () => {
  const sv = server(), st = mem(); let t = 1e12; sv.expires = 100;
  const c = createCloud({ fetch: sv.fetch, storage: st, now: () => t }); await c.signIn('a@b.c', 'good-pass');
  assert.equal(createCloud({ fetch: sv.fetch, storage: st }).signedIn, true);
  t += 200e3; await c.pull(); assert.ok(sv.calls.some((x) => x.url.includes('refresh_token')));
  assert.equal(sv.calls[sv.calls.length - 1].init.headers.Authorization, 'Bearer A2');
  c.signOut(); assert.equal(c.signedIn, false); assert.equal(createCloud({ fetch: sv.fetch, storage: st }).signedIn, false);
});

test('облако: регистрация с подтверждением почты не считается входом; в клиенте нет секретного ключа', async () => {
  const sv = server(), c = createCloud({ fetch: sv.fetch, storage: mem() });
  const r = await c.signUp('n@b.c', 'good-pass'); assert.equal(r.ok, true); assert.equal(r.signedIn, false); assert.equal(c.signedIn, false);
  const C = await import('../src/config.js'); assert.ok(C.CLOUD_KEY.startsWith('sb_publishable_')); assert.ok(!/secret|service_role/i.test(C.CLOUD_KEY));
});

test('облако Claude: пустое, запись по ревизии, конфликт', async () => {
  const { createClaudeCloud } = await import('../src/cloud.js');
  const m = new Map();
  const db = { collection: (p) => ({ doc: (id) => ({ get: async () => ({ exists: m.has(p + id), data: () => m.get(p + id) }), set: async (d) => { m.set(p + id, d); } }) }) };
  const c = createClaudeCloud(db, 'u1');
  assert.deepEqual(await c.pull(), { ok: true, empty: true });
  assert.equal((await c.push('a', 0)).rev, 1); assert.equal((await c.push('b', 1)).rev, 2);
  assert.equal((await c.push('stale', 1)).reason, 'conflict'); assert.equal((await c.pull()).data, 'b');
  assert.equal((await c.push('x'.repeat(200000), 2)).reason, 'too_big');
});

test('облако: проверка покупки идёт на сервер с токеном входа, без входа не отправляется', async () => {
  const sent = [];
  const f = async (url, init) => { sent.push({ url, init }); const u = new URL(url);
    if (u.pathname === '/auth/v1/token') return { status: 200, json: async () => ({ access_token: 'A1', refresh_token: 'R1', expires_in: 3600, user: { email: 'a@b.c' } }) };
    return { status: 200, json: async () => ({ ok: true }) }; };
  const c = createCloud({ fetch: f, storage: mem() });
  assert.equal((await c.verifyPurchase('t'.repeat(30), 'dia50')).reason, 'auth');
  await c.signIn('a@b.c', 'pw12345678');
  const r = await c.verifyPurchase('t'.repeat(30), 'dia50'); assert.equal(r.ok, true);
  const last = sent[sent.length - 1]; assert.ok(last.url.endsWith('/functions/v1/verify-purchase')); assert.equal(last.init.headers.Authorization, 'Bearer A1');
  assert.deepEqual(JSON.parse(last.init.body), { purchaseToken: 't'.repeat(30), packId: 'dia50' });
});
