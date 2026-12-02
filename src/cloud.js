// Облачные сохранения через REST Supabase (без внешних библиотек). Сервер хранит строку-код сохранения и номер ревизии rev.
// Запись идёт только с условием «rev не изменился»: если другое устройство успело сохранить раньше, запись отклоняется (conflict),
// и игра предлагает выбрать, какой прогресс оставить. Так прогресс не перезаписывается молча.
import * as C from './config.js';

const KEY = 'be_cloud_session';

export function createCloud(opts = {}) {
  const url = (opts.url || C.CLOUD_URL).replace(/\/+$/, ''), apikey = opts.key || C.CLOUD_KEY;
  const f = opts.fetch || ((...a) => fetch(...a)), store = opts.storage || null, now = opts.now || (() => Date.now());
  let sess = null;
  try { sess = store && JSON.parse(store.getItem(KEY) || 'null'); } catch (e) { sess = null; }
  if (sess && (typeof sess.access_token !== 'string' || typeof sess.refresh_token !== 'string')) sess = null;

  function keep(s) {
    sess = s; try { if (store) { if (s) store.setItem(KEY, JSON.stringify(s)); else store.removeItem(KEY); } } catch (e) { /* не критично */ }
  }
  async function call(path, init = {}, auth = true) {
    const headers = { apikey, 'Content-Type': 'application/json', ...(init.headers || {}) };
    if (auth && sess) headers.Authorization = 'Bearer ' + sess.access_token;
    let r;
    const ac = typeof AbortController === 'function' ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), 15000) : 0;
    try { r = await f(url + path, { ...init, headers, ...(ac ? { signal: ac.signal } : {}) }); } catch (e) { return { status: 0, body: null, net: true }; } finally { if (to) clearTimeout(to); }
    let body = null; try { body = await r.json(); } catch (e) { body = null; }
    return { status: r.status, body };
  }
  const errText = (b) => String((b && (b.error_description || b.msg || b.message || b.error)) || '');
  function toSession(b) {
    if (!b || typeof b.access_token !== 'string' || typeof b.refresh_token !== 'string') return null;
    return { access_token: b.access_token, refresh_token: b.refresh_token, exp: now() + Math.max(60, Number(b.expires_in) || 3600) * 1000, email: (b.user && b.user.email) || (sess && sess.email) || '' };
  }
  async function refresh() {
    if (!sess) return false;
    const r = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: sess.refresh_token }) }, false);
    if (r.net) return false;
    const s = r.status === 200 ? toSession(r.body) : null;
    if (!s) { if (r.status >= 400 && r.status < 500) keep(null); return false; }
    keep(s); return true;
  }
  async function ensure() { if (!sess) return false; if (sess.exp - now() > 60000) return true; return refresh(); }

  async function signUp(email, password) {
    const r = await call('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) }, false);
    if (r.net) return { ok: false, reason: 'network' };
    if (r.status >= 400) return { ok: false, reason: 'rejected', text: errText(r.body) };
    const s = toSession(r.body); if (s) { s.email = s.email || email; keep(s); return { ok: true, signedIn: true }; }
    return { ok: true, signedIn: false }; // включено подтверждение почты
  }
  async function signIn(email, password) {
    const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }, false);
    if (r.net) return { ok: false, reason: 'network' };
    const s = r.status === 200 ? toSession(r.body) : null;
    if (!s) return { ok: false, reason: 'rejected', text: errText(r.body) };
    s.email = s.email || email; keep(s); return { ok: true };
  }
  function signOut() { keep(null); }

  // Скачать: { ok:true, empty:true } если облачного сохранения ещё нет, иначе { ok:true, data, rev, at }
  async function pull() {
    if (!(await ensure())) return { ok: false, reason: 'auth' };
    const r = await call('/rest/v1/saves?select=data,rev,updated_at&limit=1');
    if (r.net) return { ok: false, reason: 'network' };
    if (r.status === 401) return { ok: false, reason: 'auth' };
    if (r.status !== 200 || !Array.isArray(r.body)) return { ok: false, reason: 'server' };
    if (!r.body.length) return { ok: true, empty: true };
    const row = r.body[0];
    if (typeof row.data !== 'string' || !Number.isInteger(row.rev)) return { ok: false, reason: 'server' };
    return { ok: true, data: row.data, rev: row.rev, at: row.updated_at };
  }
  // Записать: rev = известная ревизия (0 — сохранения в облаке ещё нет). Конфликт — { ok:false, reason:'conflict' }
  async function push(data, rev) {
    if (!(await ensure())) return { ok: false, reason: 'auth' };
    if (typeof data !== 'string' || data.length > 190000) return { ok: false, reason: 'too_big' };
    const prefer = { Prefer: 'return=representation' };
    let r;
    if (!rev) r = await call('/rest/v1/saves', { method: 'POST', headers: prefer, body: JSON.stringify({ data }) });
    else r = await call('/rest/v1/saves?rev=eq.' + Number(rev), { method: 'PATCH', headers: prefer, body: JSON.stringify({ data, rev: rev + 1, updated_at: new Date(now()).toISOString() }) });
    if (r.net) return { ok: false, reason: 'network' };
    if (r.status === 401) return { ok: false, reason: 'auth' };
    if (r.status === 409) return { ok: false, reason: 'conflict' };
    if (r.status >= 400 || !Array.isArray(r.body)) return { ok: false, reason: 'server' };
    if (!r.body.length) return { ok: false, reason: 'conflict' };
    return { ok: true, rev: r.body[0].rev };
  }
  // Проверка покупки Google Play на сервере (Edge Function). Начисляет только сервер-подтверждённая покупка.
  async function verifyPurchase(purchaseToken, packId) {
    if (!(await ensure())) return { ok: false, reason: 'auth' };
    const r = await call('/functions/v1/verify-purchase', { method: 'POST', body: JSON.stringify({ purchaseToken, packId }) });
    if (r.net) return { ok: false, reason: 'network' };
    if (r.status === 200 && r.body && r.body.ok === true) return { ok: true, already: !!r.body.already };
    return { ok: false, reason: (r.body && r.body.reason) || 'rejected' };
  }
  return { signUp, signIn, signOut, pull, push, verifyPurchase, get email() { return sess ? sess.email : ''; }, get signedIn() { return !!sess; } };
}

// Второй вариант облака: встроенная база страницы claude.ai (db + user). Нужен, потому что страница игры внутри claude.ai
// не может обращаться к внешним серверам. Данные лежат в личной области игрока (data/users/<id>/), другие их не видят.
// Тот же интерфейс, что у createCloud, но вход не нужен: игрока определяет сама платформа.
export function createClaudeCloud(db, userId) {
  const doc = () => db.collection('data/users/' + userId).doc('save');
  async function read() { const s = await doc().get(); const d = s.exists ? s.data() : null; return d && typeof d.data === 'string' && Number.isInteger(d.rev) ? d : null; }
  return {
    kind: 'claude', signedIn: true, email: 'Claude',
    signUp: async () => ({ ok: false, reason: 'n/a' }), signIn: async () => ({ ok: false, reason: 'n/a' }), signOut() {},
    async pull() {
      try { const d = await read(); return d ? { ok: true, data: d.data, rev: d.rev, at: d.at } : { ok: true, empty: true }; } catch (e) { return { ok: false, reason: 'server' }; }
    },
    verifyPurchase: async () => ({ ok: false, reason: 'auth' }),
    async push(data, rev) {
      if (typeof data !== 'string' || data.length > 190000) return { ok: false, reason: 'too_big' };
      try {
        const d = await read(); const cur = d ? d.rev : 0;
        if (cur !== (rev || 0)) return { ok: false, reason: 'conflict' };
        await doc().set({ data, rev: cur + 1, at: new Date().toISOString() });
        return { ok: true, rev: cur + 1 };
      } catch (e) { return { ok: false, reason: 'server' }; }
    },
  };
}
