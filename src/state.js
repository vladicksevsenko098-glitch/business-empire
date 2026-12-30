// Состояние игры и сохранения: версия формата, контрольная сумма, резервная копия, миграция старых сохранений.
import { initMarket } from './market.js';
import * as NL from './north.js';
import { MAX_RECEIPTS, PREMIUM, PREMIUM_EXPANSIONS, CITIES, VENTURES, BRANCH_MAX, STOCKS, STOCK_MIN_X, STOCK_MAX_X, STOCK_HISTORY, SAVE_VERSION, SAVE_KEY, MAX_NUM, RIVAL_START, HISTORY_POINTS, TASK_DEFS, LANGS, ROUTES } from './config.js';

const LANG_CODES = LANGS.map((l) => l.code);
const zeroStocks = () => Object.fromEntries(STOCKS.map((x) => [x.id, 0]));
export function fresh(now = Date.now()) {
  return {
    cash: 0, run: 0, total: 0, owned: {}, mgr: {}, staff: {}, ups: {}, cities: {}, ach: {}, inv: 0, ipos: 0,
    boost: 0, perm: false, auto: false, pass: 0, skins: {}, skin: '',
    rival: RIVAL_START, acq: 0, mktUntil: 0, mktMult: 1, adUntil: 0, adCool: 0,
    lastDaily: '', lastDailyTs: 0, streak: 0, clicks: 0,
    stats: { bought: 0, hired: 0, events: 0, crowd: 0, deposits: 0, repaid: 0, props: 0, trades: 0, stockProfit: 0, branches: 0 }, prop: {}, br: {}, pre: {},
    stk: initMarket(now), sh: zeroStocks(), basis: zeroStocks(), rankIdx: 0,
    bank: { dep: 0, debt: 0, t: now },
    lang: '', sound: true, calm: false, tut: 0, hq: '',
    dia: 0, offX: false, rcpt: [], adDay: { key: '', n: 0 },
    daily: { key: '', list: [] }, weekly: { key: '', list: [] }, hist: [],
    north: null, coll: { nl: false, marks: {}, cards: {}, decor: {}, theme: 0 }, route: { id: '', t: 0, got: {} },
    t: now, maxSeen: now,
  };
}

const NUM_KEYS = ['cash', 'run', 'total', 'inv', 'ipos', 'boost', 'pass', 'rival', 'acq', 'mktUntil', 'mktMult', 'adUntil', 'adCool', 'lastDailyTs', 'streak', 'clicks', 'rankIdx', 'tut', 'dia', 't', 'maxSeen'];
const MAP_KEYS = ['owned', 'prop', 'mgr', 'staff', 'ups', 'cities', 'ach', 'skins', 'stats'];

const nn0 = (x, d) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.min(Number(x), MAX_NUM) : d);
function sanitizeTasks(t) {
  if (!t || typeof t !== 'object' || typeof t.key !== 'string' || !Array.isArray(t.list)) return { key: '', list: [] };
  const list = t.list.filter((x) => x && TASK_DEFS.some((d) => d.k === x.k) && Number.isFinite(x.base) && Number.isFinite(x.target) && x.target > 0)
    .map((x) => ({ k: x.k, base: Math.max(0, x.base), target: x.target, claimed: !!x.claimed }));
  return { key: t.key, list };
}

function cleanRoute(r) {
  const o = { id: '', t: 0, got: {} };
  if (!r || typeof r !== 'object') return o;
  if (ROUTES.some((x) => x.id === r.id)) o.id = r.id;
  o.t = Number.isFinite(r.t) && r.t >= 0 ? Math.min(r.t, MAX_NUM) : 0;
  if (r.got && typeof r.got === 'object') for (const x of ROUTES) if (r.got[x.id] === 1) o.got[x.id] = 1;
  if (o.id) o.got[o.id] = 1;
  return o;
}

// Приводит любое сохранение к безопасному виду: без NaN, Infinity, отрицательных значений и чужих типов.
export function sanitize(raw, now = Date.now()) {
  const base = fresh(now);
  const S = Object.assign(fresh(now), raw && typeof raw === 'object' ? raw : {}); // base остаётся чистым запасным вариантом
  for (const k of NUM_KEYS) {
    let v = Number(S[k]);
    if (!Number.isFinite(v) || v < 0) v = base[k];
    S[k] = Math.min(v, MAX_NUM);
  }
  if (S.mktMult <= 0 || S.mktMult > 10) S.mktMult = 1;
  for (const k of MAP_KEYS) {
    if (!S[k] || typeof S[k] !== 'object' || Array.isArray(S[k])) { S[k] = {}; continue; }
    for (const id of Object.keys(S[k])) {
      const val = S[k][id];
      if (typeof val === 'number') { if (!Number.isFinite(val) || val < 0) S[k][id] = 0; else S[k][id] = Math.floor(val); }
    }
  }
  for (const k of ['bought', 'hired', 'events', 'crowd', 'deposits', 'repaid', 'props', 'trades', 'stockProfit', 'branches']) if (!Number.isFinite(S.stats[k])) S.stats[k] = 0;
  S.rankIdx = Math.floor(S.rankIdx);
  { // филиалы: только известные города и бизнесы, целые неотрицательные числа
    const src = S.br && typeof S.br === 'object' && !Array.isArray(S.br) ? S.br : {}; S.br = {};
    for (const c of CITIES) { const m = src[c.id]; if (!m || typeof m !== 'object') continue; const o = {}; for (const v of VENTURES) { const n = Math.floor(Number(m[v.id])); if (Number.isFinite(n) && n > 0) o[v.id] = Math.min(n, BRANCH_MAX); } if (Object.keys(o).length) S.br[c.id] = o; }
  }
  { // премиум-бизнесы: только известные объекты, уровень — целое число от 1 до 1 + число расширений
    const src = S.pre && typeof S.pre === 'object' && !Array.isArray(S.pre) ? S.pre : {}; S.pre = {};
    for (const p of PREMIUM) { const n = Math.floor(Number(src[p.id])); if (Number.isFinite(n) && n >= 1) S.pre[p.id] = Math.min(n, 1 + PREMIUM_EXPANSIONS.length); }
  }
  { // биржа: цены в пределах допустимого, акции и затраты — неотрицательные числа
    const m = S.stk && typeof S.stk === 'object' ? S.stk : {}, init = initMarket(now), out = { seed: Number.isFinite(m.seed) ? m.seed | 0 : init.seed, acc: nn0(m.acc, 0), p: {}, h: {} };
    for (const s of STOCKS) {
      const p = Number(m.p && m.p[s.id]); out.p[s.id] = Number.isFinite(p) && p >= s.base * STOCK_MIN_X && p <= s.base * STOCK_MAX_X ? p : s.base;
      out.h[s.id] = m.h && Array.isArray(m.h[s.id]) ? m.h[s.id].filter((x) => Number.isFinite(x) && x > 0).slice(-STOCK_HISTORY) : [];
      if (!out.h[s.id].length) out.h[s.id] = [out.p[s.id]];
    }
    S.stk = out;
    for (const k of ['sh', 'basis']) { const src = S[k] && typeof S[k] === 'object' && !Array.isArray(S[k]) ? S[k] : {}; S[k] = {}; for (const s of STOCKS) S[k][s.id] = nn0(src[s.id], 0); }
  }
  const bk = S.bank && typeof S.bank === 'object' ? S.bank : {};
  const nn = (x, d) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.min(Number(x), MAX_NUM) : d);
  S.bank = { dep: nn(bk.dep, 0), debt: nn(bk.debt, 0), t: nn(bk.t, S.t) };
  for (const kind of ['daily', 'weekly']) S[kind] = sanitizeTasks(S[kind]);
  S.hist = Array.isArray(S.hist) ? S.hist.filter((x) => Number.isFinite(x) && x >= 0).slice(-HISTORY_POINTS) : [];
  if (!CITIES.some((c) => c.id === S.hq && S.cities[c.id])) S.hq = '';
  S.perm = !!S.perm; S.auto = !!S.auto;
  S.offX = !!S.offX; S.rcpt = Array.isArray(S.rcpt) ? S.rcpt.filter((x) => typeof x === 'string' && x.length <= 80).slice(-MAX_RECEIPTS) : [];
  S.adDay = S.adDay && typeof S.adDay.key === 'string' && Number.isFinite(S.adDay.n) && S.adDay.n >= 0 ? { key: S.adDay.key, n: Math.floor(S.adDay.n) } : { key: '', n: 0 };
  S.sound = S.sound !== false; S.tut = Math.floor(S.tut);
  if (!LANG_CODES.includes(S.lang)) S.lang = '';
  S.north = NL.clean(S.north, now); S.coll = NL.cleanColl(S.coll, S.north); S.route = cleanRoute(S.route);
  S.calm = S.calm === true;
  S.skin = typeof S.skin === 'string' ? S.skin : '';
  if (S.skin === 'polar' && !S.coll.theme) S.skin = ''; // тема «Полярная ночь» — только после финала события
  S.lastDaily = typeof S.lastDaily === 'string' ? S.lastDaily : '';
  return S;
}

// Старые сохранения (v1/v2) не имели поля версии и maxSeen.
export function migrate(raw, now = Date.now()) {
  const legacy = !raw || raw.v === undefined;
  const S = sanitize(raw, now);
  if (legacy) {
    S.maxSeen = Math.max(S.t, S.maxSeen);
    S.lastDailyTs = S.lastDailyTs || 0;
  }
  return S;
}

function sum(str) { // FNV-1a: ловит повреждение файла, это не защита от читеров
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}
export function encode(S) {
  const data = JSON.stringify(S);
  return JSON.stringify({ v: SAVE_VERSION, sum: sum(data), data });
}
export function decode(text) {
  const o = JSON.parse(text);
  if (!o || typeof o.data !== 'string') throw new Error('bad envelope');
  if (o.sum !== sum(o.data)) throw new Error('checksum mismatch');
  if (o.v > SAVE_VERSION) throw new Error('save from a newer version');
  return JSON.parse(o.data);
}

// Резервная копия: текстовый код сохранения. Импорт проверяет контрольную сумму и чистит данные, как обычная загрузка.
export function exportCode(S) { return encode(S); }
export function importCode(text, now = Date.now()) {
  try { return { ok: true, S: sanitize(decode(String(text || '').trim()), now) }; } catch (e) { return { ok: false }; }
}

// storage — любой объект с getItem/setItem (localStorage или тестовая заглушка)
export function save(storage, S, now = Date.now()) {
  try {
    S.t = now;
    const prev = storage.getItem(SAVE_KEY);
    if (prev) { try { decode(prev); storage.setItem(SAVE_KEY + '.bak', prev); } catch (e) { /* повреждённую копию не сохраняем как резерв */ } }
    storage.setItem(SAVE_KEY, encode(S));
    return true;
  } catch (e) { return false; }
}

export function load(storage, now = Date.now()) {
  const tryKey = (k) => { try { const t = storage.getItem(k); return t ? decode(t) : null; } catch (e) { return null; } };
  let d = tryKey(SAVE_KEY);
  if (d) return { state: migrate(d, now), source: 'main' };
  d = tryKey(SAVE_KEY + '.bak');
  if (d) return { state: migrate(d, now), source: 'backup' };
  for (const k of ['bizEmpireV2', 'bizEmpireV1']) { // прототип без версии
    try { const t = storage.getItem(k); if (t) return { state: migrate(JSON.parse(t), now), source: 'legacy' }; } catch (e) { /* пропускаем */ }
  }
  return { state: fresh(now), source: 'new' };
}
