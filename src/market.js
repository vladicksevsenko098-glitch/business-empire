// Биржа. Чистая логика без DOM. Цены меняются шагами, пока игра открыта (по накопленному активному времени),
// а не по настоящим часам: перевод часов на устройстве ничего не даёт. Случайность идёт от сохранённого seed.
import * as C from './config.js';
import * as E from './economy.js';

export function initMarket(seed = 1) {
  const p = {}, h = {};
  for (const s of C.STOCKS) { p[s.id] = s.base; h[s.id] = [s.base]; }
  return { seed: seed | 0, acc: 0, p, h };
}
function rnd(M) { // mulberry32, состояние хранится в сохранении
  M.seed = (M.seed + 0x6D2B79F5) | 0;
  let t = Math.imul(M.seed ^ (M.seed >>> 15), 1 | M.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function gauss(M) { const u = Math.max(rnd(M), 1e-9), v = rnd(M); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export function marketStep(S) {
  const M = S.stk;
  for (const s of C.STOCKS) {
    let r = s.drift + C.STOCK_REVERT * Math.log(s.base / M.p[s.id]) + s.vol * gauss(M);
    if (rnd(M) < C.STOCK_SHOCK_P) r += (rnd(M) < 0.5 ? -1 : 1) * s.vol * 4; // редкий резкий скачок
    const p = M.p[s.id] * Math.exp(Math.max(-0.5, Math.min(0.5, r)));
    M.p[s.id] = Math.min(s.base * C.STOCK_MAX_X, Math.max(s.base * C.STOCK_MIN_X, p));
    const h = M.h[s.id]; h.push(M.p[s.id]); if (h.length > C.STOCK_HISTORY) h.splice(0, h.length - C.STOCK_HISTORY);
  }
}
// dt — секунды активной игры. Возвращает число сделанных шагов (не больше 10 за вызов).
export function tickMarket(S, dt) {
  const M = S.stk; M.acc += Math.max(0, Math.min(dt, 5)); let n = 0;
  while (M.acc >= C.STOCK_STEP_SEC && n < 10) { M.acc -= C.STOCK_STEP_SEC; marketStep(S); n++; }
  if (M.acc > C.STOCK_STEP_SEC) M.acc = C.STOCK_STEP_SEC;
  return n;
}

// Событие сдвигает все цены на долю pct (в пределах допустимого)
export function shiftPrices(S, pct) {
  for (const s of C.STOCKS) { const p = S.stk.p[s.id] * (1 + pct); S.stk.p[s.id] = Math.min(s.base * C.STOCK_MAX_X, Math.max(s.base * C.STOCK_MIN_X, p)); S.stk.h[s.id].push(S.stk.p[s.id]); if (S.stk.h[s.id].length > C.STOCK_HISTORY) S.stk.h[s.id].shift(); }
}
export const unlocked = (S) => E.rankIndex(S) >= C.STOCK_RANK;
export function portfolioValue(S) { return C.STOCKS.reduce((v, s) => v + (S.sh[s.id] || 0) * S.stk.p[s.id], 0); }
export function portfolioCap(S, tn) { return Math.max(C.STOCK_CAP_MIN, E.ips(S, tn) * C.STOCK_CAP_SEC); }
export const buyPrice = (S, id) => S.stk.p[id] * (1 + C.STOCK_SPREAD);
export const sellPrice = (S, id) => S.stk.p[id] * (1 - C.STOCK_SPREAD);
// Доход от дивидендов в секунду (с учётом общего множителя нет: это доля от стоимости пакета)
export function dividendPerSec(S) { return C.STOCKS.reduce((v, s) => v + (S.sh[s.id] || 0) * S.stk.p[s.id] * s.div / 3600, 0); }

const fail = (msg, vars) => ({ ok: false, msg, vars });
// amount — сумма в деньгах (или 'max'); покупка по цене с наценкой, дробные акции допускаются
export function buyStock(S, id, amount, tn) {
  const s = C.STOCKS.find((x) => x.id === id);
  if (!s) return fail('Неизвестная акция');
  if (!unlocked(S)) return fail('Биржа откроется со званием «{r}»', { r: C.RANKS[C.STOCK_RANK].n });
  const room = Math.max(0, portfolioCap(S, tn) - portfolioValue(S));
  const spend = Math.min(amount === 'max' ? Infinity : amount, S.cash, room);
  if (!(spend >= 0.01)) return fail(room < 0.01 ? 'Лимит портфеля достигнут' : 'Не хватает денег');
  const q = spend / buyPrice(S, id);
  S.cash -= spend; S.sh[id] = (S.sh[id] || 0) + q; S.basis[id] = (S.basis[id] || 0) + spend; S.stats.trades++;
  return { ok: true, amount: spend, msg: 'Куплено акций на: ' };
}
// fraction — доля пакета (0..1]
export function sellStock(S, id, fraction = 1) {
  const have = S.sh[id] || 0;
  if (!(have > 0)) return fail('У вас нет этих акций');
  const f = Math.min(1, Math.max(0, fraction)), q = have * f;
  const got = q * sellPrice(S, id), basis = (S.basis[id] || 0) * f;
  S.sh[id] = have - q; S.basis[id] = Math.max(0, (S.basis[id] || 0) - basis);
  if (S.sh[id] < 1e-12) { S.sh[id] = 0; S.basis[id] = 0; }
  S.cash = Math.min(C.MAX_NUM, S.cash + got); S.stats.trades++;
  if (got > basis) S.stats.stockProfit = Math.min(C.MAX_NUM, (S.stats.stockProfit || 0) + (got - basis));
  return { ok: true, amount: got, profit: got - basis, msg: 'Продано акций на: ' };
}
