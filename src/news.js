// Новости и события: выбор следующего события и заголовки для ленты. Чистая логика без DOM.
import * as C from './config.js';
import * as E from './economy.js';
import * as M from './market.js';

export function eventAllowed(S, e) {
  const r = e.req || {};
  if (r.cities && E.cityCount(S) < r.cities) return false;
  if (r.prop && E.propCount(S) < r.prop) return false;
  if (r.stocks && !M.unlocked(S)) return false;
  return true;
}
// rnd — функция случайных чисел (для тестов), last — id прошлого события, чтобы не повторять подряд
export function pickEvent(S, rnd = Math.random, last = '') {
  let pool = C.EVENTS.filter((e) => eventAllowed(S, e) && e.id !== last);
  if (!pool.length) pool = C.EVENTS.filter((e) => eventAllowed(S, e));
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
}

// Заголовки строятся из реального состояния игры; шаблоны переводятся через t() в интерфейсе.
export function headlines(S, tn) {
  const out = [];
  if (M.unlocked(S)) {
    let best = null;
    for (const s of C.STOCKS) { const h = S.stk.h[s.id]; if (h.length < 3) continue; const ch = S.stk.p[s.id] / h[Math.max(0, h.length - 12)] - 1; if (!best || Math.abs(ch) > Math.abs(best.ch)) best = { s, ch }; }
    if (best && Math.abs(best.ch) >= 0.02) out.push({ text: best.ch > 0 ? 'Акции «{n}» выросли на {p}% за последние минуты' : 'Акции «{n}» подешевели на {p}% за последние минуты', vars: { n: best.s.n, p: Math.round(Math.abs(best.ch) * 100) } });
  }
  const ri = E.rankIndex(S), next = C.RANKS[ri + 1];
  if (next) out.push({ text: 'До звания «{r}» осталось заработать {n}', vars: { r: next.n, n: next.at - S.total } , fmt: ['n'] });
  if (S.bank.debt > 0) out.push({ text: 'Банк напоминает: долг растёт на 4% в час', vars: {} });
  else if (S.cash > 1e4 && S.cash > E.ips(S, tn) * 600) out.push({ text: 'Деньги лежат без дела: вклад в банке приносит 2% в час', vars: {} });
  if (E.propUnlocked(S) && E.propCount(S) === 0) out.push({ text: 'Эксперты советуют вложиться в недвижимость', vars: {} });
  if (E.cityCount(S) > 0 && !S.hq) out.push({ text: 'Выберите штаб-квартиру: она даёт особый эффект', vars: {} });
  if (!out.length) out.push({ text: 'Рынок спокоен, бизнес идёт своим чередом', vars: {} });
  return out;
}
