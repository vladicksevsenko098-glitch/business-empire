// «Северное сияние»: личный сезон на 21 сутки, порт из трёх районов, портовые контракты, жетоны и коллекция.
// Чистая логика без DOM. Время tt — «доверенное» (не раньше самого позднего виденного), поэтому перевод часов назад ничего не даёт.
// Платных покупок здесь нет. Единственная монетизация — добровольный ролик на один дополнительный рейс в сутки.
import * as C from './config.js';

const N = C.NORTH, DAY = 864e5, GOAL = N.goal, TOTAL = GOAL * N.districts;
export const DISTRICTS = ['market', 'yard', 'light'];
export const DAY_MS = DAY;

const int = (x, max, min = 0) => (Number.isSafeInteger(x) && x >= min ? Math.min(x, max) : min);
const bool = (x) => x === true;
const total = (w) => w.port[0] + w.port[1] + w.port[2];
function dateKey(ms) { const d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function addDia(S, n) { if (Number.isFinite(n) && n > 0) S.dia = Math.min(C.MAX_NUM, S.dia + Math.floor(n)); }

export const goal = GOAL;
export const totalPoints = total;
export const stage = (points) => Math.min(4, Math.floor(points / 10));

/* ---------- Состояние и проверка ---------- */
const freshProgress = () => ({ n: 0, set: [false, false, false], rec: 0, lh: 0, yard: false, tail: false, fair: false, clicks: 0, mile: false });
function cleanProgress(p) {
  const o = freshProgress(); if (!p || typeof p !== 'object') return o;
  o.n = int(p.n, 200); o.rec = int(p.rec, 200); o.lh = int(p.lh, 200); o.clicks = int(p.clicks, 10);
  o.set = [0, 1, 2].map((i) => bool(p.set && p.set[i])); o.yard = bool(p.yard); o.tail = bool(p.tail); o.fair = bool(p.fair); o.mile = bool(p.mile);
  return o;
}
function cleanContract(x, d) {
  const ids = C.NORTH_CONTRACTS.map((c) => c.id), o = { sh: -1, offer: [], pick: '', ps: -1, pr: freshProgress(), ds: -1, tok: 0, dt: -1, stuck: false };
  if (!x || typeof x !== 'object') return o;
  o.sh = int(x.sh, 20, -1); if (!Number.isSafeInteger(x.sh) || x.sh < 0) o.sh = -1;
  o.offer = Array.isArray(x.offer) ? x.offer.filter((id) => ids.includes(id)).slice(0, 2) : [];
  o.pick = ids.includes(x.pick) ? x.pick : ''; o.ps = o.pick && Number.isSafeInteger(x.ps) && x.ps >= 0 && x.ps <= d ? x.ps : (o.pick ? d : -1);
  o.pr = cleanProgress(x.pr); o.ds = Number.isSafeInteger(x.ds) && x.ds >= -1 && x.ds <= d ? x.ds : -1;
  o.tok = int(x.tok, N.dayTokenMax * 4); o.dt = Number.isSafeInteger(x.dt) && x.dt >= -1 && x.dt <= d ? x.dt : -1; o.stuck = bool(x.stuck);
  return o;
}
// Возвращает безопасный блок сезона или null. Повреждённый блок целиком отбрасывается: награды за него не выдаются.
export function clean(x, now = Date.now()) {
  if (!x || typeof x !== 'object' || !Number.isSafeInteger(x.start) || x.start <= 0 || x.start > now + DAY) return null;
  if (!Array.isArray(x.port) || x.port.length !== 3 || !x.port.every((v) => Number.isSafeInteger(v) && v >= 0 && v <= GOAL)) { if (x.port !== undefined) return null; }
  const d = int(x.d, N.days - 1);
  const w = {
    id: typeof x.id === 'string' && x.id.length <= 24 ? x.id : N.id, v: 1, start: x.start,
    port: [0, 1, 2].map((i) => int(x.port && x.port[i], GOAL)), d,
    clicks: int(x.clicks, N.actionsForTrip), deal: bool(x.deal), used: int(x.used, 8), ad: bool(x.ad),
    adId: typeof x.adId === 'string' && /^[\w:.-]{1,48}$/.test(x.adId) ? x.adId : '', seq: int(x.seq, 200), fin: bool(x.fin),
    ct: cleanContract(x.ct, d),
  };
  if (total(w) === TOTAL) w.fin = true;
  return w;
}
export function cleanColl(c, w) {
  const o = { nl: false, marks: {}, cards: {}, decor: {}, theme: 0 };
  if (c && typeof c === 'object') {
    o.nl = bool(c.nl); o.theme = c.theme === 1 ? 1 : 0;
    if (c.marks && typeof c.marks === 'object') o.marks.master = c.marks.master === 1 ? 1 : undefined;
    if (c.cards && typeof c.cards === 'object') for (const k of DISTRICTS) if (typeof c.cards[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.cards[k])) o.cards[k] = c.cards[k];
    if (c.decor && typeof c.decor === 'object') for (const d of C.NORTH_DECOR) if (c.decor[d.id] === 1 || c.decor[d.id] === 2) o.decor[d.id] = c.decor[d.id]; // 1 — включено, 2 — выключено
  }
  if (o.marks.master === undefined) delete o.marks.master;
  // перенос из прототипа 1.8.0-preview: полностью восстановленный порт даёт право на множитель
  if (w && total(w) === TOTAL) { o.nl = true; o.marks.master = 1; o.theme = 1; }
  return o;
}

/* ---------- Время и окно допуска ---------- */
export function canStart(tt) { return N.testOpen || (tt >= N.openFrom && tt < N.openFrom + N.openDays * DAY); }
export function inSeason(w, tt) { return !!w && tt >= w.start && tt < w.start + N.days * DAY; }
export function active(w, tt) { return inSeason(w, tt) && total(w) < TOTAL; }
export function finished(w) { return !!w && total(w) === TOTAL; }
export function dayEnd(w) { return w.start + (w.d + 1) * DAY; }

// Переход к новым суткам: счётчики обнуляются до обработки любого действия. Возвращает true, если сутки актуальны.
export function sync(S, tt) {
  const w = S.north; if (!w || !inSeason(w, tt)) return false;
  const d = Math.min(N.days - 1, Math.floor((tt - w.start) / DAY));
  if (d > w.d) { Object.assign(w, { d, clicks: 0, deal: false, used: 0, ad: false }); rollContracts(S); }
  else if (w.ct.sh !== w.d) rollContracts(S);
  return d === w.d;
}

/* ---------- Рейсы ---------- */
export function left(w) { return Math.max(0, N.freeTrips + (w.clicks >= N.clicksForTrip ? 1 : 0) + (w.deal || w.clicks >= N.actionsForTrip ? 1 : 0) + (w.ad ? 1 : 0) - w.used); }
export function tripsToday(w) { return N.freeTrips + 1 + 1 + 1; } // максимум за сутки: 3 бесплатных + 2 за игру + 1 за ролик
export function recommended(w) { let i = (w.seq + 2 * w.d) % 3; if (total(w) < TOTAL) while (w.port[i] >= GOAL) i = (i + 1) % 3; return i; }
export function reward(w, i) { return Math.max(0, Math.min(GOAL - w.port[i], i === recommended(w) ? 3 : 2)); }
// Действие игры, засчитываемое в рейсы: 'click' — ручное нажатие «Работать», 'deal' — покупка, найм менеджера или сотрудника
export function count(S, tt, kind) {
  const w = S.north; if (!sync(S, tt) || !active(w, tt)) return;
  if (kind === 'deal') w.deal = true; else { w.clicks = Math.min(N.actionsForTrip, w.clicks + 1); if (w.ct.pick) { w.ct.pr.clicks = Math.min(10, w.ct.pr.clicks + 1); if (done(w.ct.pick, w.ct.pr)) { w.ct.last = finishContract(S); } else progress(S); } }
}
// Не нашёл ли игрок причину, по которой кнопка недоступна: возвращает код для текста
export function blocked(S, tt, i) {
  const w = S.north; if (!w) return 'none'; if (!inSeason(w, tt)) return 'ended'; if (finished(w)) return 'done';
  if (!sync(S, tt)) return 'time';
  if (w.port[i] >= GOAL) return 'full';
  if (!left(w)) return 'trips';
  return '';
}

export function send(S, tt, i) {
  const w = S.north;
  if (!w || ![0, 1, 2].includes(i) || blocked(S, tt, i) || !active(w, tt)) return null;
  const rec = i === recommended(w), old = w.port[i], n = Math.min(GOAL - old, rec ? 3 : 2);
  w.port[i] += n; w.seq++; w.used++;
  let dia = Math.floor(w.port[i] / 10) - Math.floor(old / 10), fin = false, card = false;
  if (w.port[i] === GOAL && !S.coll.cards[DISTRICTS[i]]) { S.coll.cards[DISTRICTS[i]] = dateKey(tt); card = true; }
  if (total(w) === TOTAL && !w.fin) { w.fin = true; fin = true; dia += C.NORTH_DIA_FINAL; S.coll.nl = true; S.coll.marks.master = 1; S.coll.theme = 1; clearContract(w); }
  addDia(S, dia);
  const crossed = Math.floor(w.port[i] / 10) > Math.floor(old / 10);
  const res = { n, dia, idx: i, rec, fin, card, contract: null };
  if (!w.fin || fin) { const c = note(S, tt, i, rec, crossed); if (c) res.contract = c; }
  return res;
}

/* ---------- Портовые контракты ---------- */
const room = (w, i) => GOAL - w.port[i];
const maxDel = (w, i) => Math.ceil(room(w, i) / 2);
const allDel = (w) => maxDel(w, 0) + maxDel(w, 1) + maxDel(w, 2);
function feasible(w, id, pr) {
  const others = (skip) => [0, 1, 2].some((i) => i !== skip && room(w, i) > 0);
  switch (id) {
    case 'piers': return [0, 1, 2].every((i) => pr.set[i] || room(w, i) > 0);
    case 'ice': return allDel(w) >= Math.max(0, 2 - pr.rec);
    case 'watch': return maxDel(w, 2) >= Math.max(0, 2 - pr.lh);
    case 'dock': return pr.yard ? (pr.tail || others(1)) : (maxDel(w, 1) >= 1 && others(1));
    case 'fair': return pr.fair || room(w, 0) > 0;
    case 'mile': return pr.mile || allDel(w) > 0;
    case 'exped': return allDel(w) >= Math.max(0, 3 - pr.n);
    default: return false;
  }
}
function done(id, pr) {
  switch (id) {
    case 'piers': return pr.set.every(Boolean);
    case 'ice': return pr.rec >= 2;
    case 'watch': return pr.lh >= 2;
    case 'dock': return pr.yard && pr.tail;
    case 'fair': return pr.fair && pr.clicks >= 10;
    case 'mile': return pr.mile;
    case 'exped': return pr.n >= 3;
    default: return false;
  }
}
export function contractDone(id, pr) { return done(id, pr); }
export function contractNeed(id, pr) { // для подписи прогресса: [сделано, нужно]
  switch (id) {
    case 'piers': return [pr.set.filter(Boolean).length, 3];
    case 'ice': return [Math.min(2, pr.rec), 2];
    case 'watch': return [Math.min(2, pr.lh), 2];
    case 'dock': return [(pr.yard ? 1 : 0) + (pr.tail ? 1 : 0), 2];
    case 'fair': return [(pr.fair ? 1 : 0) + Math.min(10, pr.clicks) / 10, 2];
    case 'mile': return [pr.mile ? 1 : 0, 1];
    case 'exped': return [Math.min(3, pr.n), 3];
    default: return [0, 1];
  }
}
function clearContract(w) { w.ct.pick = ''; w.ct.ps = -1; w.ct.pr = freshProgress(); w.ct.offer = []; w.ct.stuck = false; }

// Два взаимоисключающих контракта на смену. Набор зависит только от сезона и номера смены, поэтому одинаков при каждом открытии.
export function offersFor(w) {
  const fresh = freshProgress();
  const pool = C.NORTH_CONTRACTS.map((c) => c.id).filter((id) => feasible(w, id, fresh));
  pool.sort((a, b) => hash(a + ':' + w.d + ':' + w.start) - hash(b + ':' + w.d + ':' + w.start));
  const out = pool.slice(0, 2);
  if (allDel(w) <= 2 && pool.includes('mile') && !out.includes('mile')) out[1] = 'mile'; // у финала остаётся два рейса: «Последняя миля»
  return out.filter((v, k) => out.indexOf(v) === k);
}
function rollContracts(S) {
  const w = S.north, c = w.ct; c.sh = w.d;
  if (finished(w)) { c.offer = []; return; }
  c.offer = offersFor(w);
  c.stuck = !!c.pick && !feasible(w, c.pick, c.pr);
}
export function dispatchOpen(w) { return !!w && w.seq >= 3 && !finished(w); }
export function pickContract(S, tt, id) {
  const w = S.north, c = w && w.ct;
  if (!w || !sync(S, tt) || !active(w, tt)) return { ok: false, msg: 'Экспедиция не идёт' };
  if (!dispatchOpen(w)) return { ok: false, msg: 'Диспетчерская откроется после трёх рейсов' };
  if (!c.offer.includes(id)) return { ok: false, msg: 'Этот контракт сейчас недоступен' };
  if (c.ds === w.d) return { ok: false, msg: 'Награда за эту смену уже получена: новые контракты со следующей смены' };
  if (c.pick && c.ps === w.d && !c.stuck) return { ok: false, msg: 'Контракт на эту смену уже выбран: заменить можно со следующей' };
  c.pick = id; c.ps = w.d; c.pr = freshProgress(); c.stuck = false;
  return { ok: true, msg: 'Контракт принят' };
}
// Контракт стал невозможен (район закрылся): бесплатная замена на «Экспедитора», уже сделанные доставки сохраняются (до двух)
export function rescue(S, tt) {
  const w = S.north, c = w && w.ct;
  if (!w || !sync(S, tt) || !active(w, tt) || !c.pick || !c.stuck) return { ok: false, msg: 'Замена не нужна' };
  const keep = Math.min(2, c.pr.n); c.pick = 'exped'; c.ps = w.d; c.pr = freshProgress(); c.pr.n = keep; c.stuck = false;
  if (!feasible(w, 'exped', c.pr)) { c.pick = ''; return { ok: false, msg: 'Замена не нужна' }; }
  return { ok: true, msg: 'Контракт заменён на «Экспедитор»' };
}
function progress(S) { const w = S.north, c = w.ct; if (c.pick && !c.stuck) { c.stuck = !feasible(w, c.pick, c.pr); } }
function note(S, tt, i, rec, crossed) {
  const w = S.north, c = w.ct; if (!c.pick) return null;
  const pr = c.pr; pr.n++; pr.set[i] = true; pr.rec = rec ? pr.rec + 1 : 0;
  if (i === 2) pr.lh++;
  if (i === 1) pr.yard = true; else if (pr.yard) pr.tail = true;
  if (i === 0) pr.fair = true;
  if (crossed) pr.mile = true;
  if (done(c.pick, pr)) return finishContract(S);
  c.stuck = !feasible(w, c.pick, pr);
  return null;
}
function finishContract(S) {
  const w = S.north, c = w.ct, def = C.NORTH_CONTRACTS.find((x) => x.id === c.pick), id = c.pick;
  const before = c.tok; c.tok = Math.min(N.dayTokenMax * 4, c.tok + def.tokens); c.ds = w.d;
  c.pick = ''; c.ps = -1; c.pr = freshProgress(); c.stuck = false;
  return { id, tokens: def.tokens, unlocked: unlockDecor(S, before) };
}
// Украшения по порогам жетонов: они копятся, ничего не тратится, включать и выключать можно
function unlockDecor(S, before) {
  const w = S.north, got = [];
  for (const d of C.NORTH_DECOR) if (w.ct.tok >= d.at && !S.coll.decor[d.id]) { S.coll.decor[d.id] = 1; got.push(d.id); }
  void before; return got;
}
export function decorOn(S, id) { return S.coll.decor[id] === 1; }
export function toggleDecor(S, id) { if (!S.coll.decor[id]) return false; S.coll.decor[id] = S.coll.decor[id] === 1 ? 2 : 1; return true; }
// После финала разрешено добирать жетоны ежедневным заданием до конца 21 дня. Доход не меняется.
export function canClaimDayToken(S, tt) {
  const w = S.north; if (!w || !finished(w) || !inSeason(w, tt) || !sync(S, tt)) return false;
  return w.ct.dt !== w.d && w.ct.tok < N.dayTokenMax;
}
export function claimDayToken(S, tt) {
  if (!canClaimDayToken(S, tt)) return { ok: false, msg: 'Жетон на сегодня уже получен' };
  const w = S.north, before = w.ct.tok; w.ct.tok++; w.ct.dt = w.d; return { ok: true, msg: 'Жетон получен', unlocked: unlockDecor(S, before) };
}

/* ---------- Старт, реклама ---------- */
export function start(S, tt) {
  if (S.north && S.north.id === N.id) return { ok: false, msg: 'Экспедиция уже начата' };
  if (!canStart(tt)) return { ok: false, msg: 'Событие сейчас недоступно' };
  S.north = clean({ start: tt }, tt); rollContracts(S);
  return { ok: true, msg: 'Экспедиция началась' };
}
export function adAvailable(S, tt) { const w = S.north; return !!w && active(w, tt) && sync(S, tt) && !w.ad; }
// Выдача по подтверждённому событию награды. grantId хранится вместе со счётчиком; повторный вызов с тем же id ничего не даёт.
export function grantAd(S, tt, grantId, day) {
  const w = S.north;
  if (!w || !active(w, tt) || !sync(S, tt) || w.ad || w.d !== day || typeof grantId !== 'string' || w.adId === grantId) return false;
  w.ad = true; w.adId = grantId.slice(0, 48); return true;
}
export function adGrantId(S) { const w = S.north; return w ? w.id + ':' + w.d + ':' + (w.seq) + ':' + Math.floor(Math.random() * 1e9).toString(36) : ''; }
