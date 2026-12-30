// Отчёт управляющего: сводка по настоящим расчётам экономики. Ничего не покупает и не обещает будущую доходность биржи.
import * as C from './config.js';
import * as E from './economy.js';
import * as G from './game.js';
import * as M from './market.js';

// Подпись экономики: пересчёт кандидатов нужен только когда она изменилась (покупки, города, улучшения), а не на каждом тике
export function econSig(S) {
  return JSON.stringify([S.owned, S.mgr, S.staff, S.ups, S.prop, S.br, S.cities, S.pre, S.hq, S.acq, S.inv, S.perm, S.route && S.route.id, S.coll && S.coll.nl, S.ach && Object.keys(S.ach).length]);
}
const copy = (S) => JSON.parse(JSON.stringify(S));

// Источники дохода (в секунду, с общим множителем и после расходов)
export function sources(S, tn) {
  const g = E.gmult(S, tn), out = [];
  for (const v of C.VENTURES) { const x = E.ventureIncome(S, v) * g; if (x > 0) out.push({ k: 'v', id: v.id, name: v.n, net: x }); }
  const br = E.branchNet(S) * g; if (br > 0) out.push({ k: 'branch', name: 'Филиалы в городах', net: br });
  const pr = E.premiumNetTotal(S); if (pr > 0) out.push({ k: 'prem', name: 'Премиум-бизнесы', net: pr });
  const rent = E.propRentBase(S) * E.rentMult(S, tn); if (rent > 0) out.push({ k: 'rent', name: 'Аренда недвижимости', net: rent });
  const dv = M.dividendPerSec(S); if (dv > 0) out.push({ k: 'div', name: 'Дивиденды по акциям', net: dv });
  return out.sort((a, b) => b.net - a.net);
}

// Кандидаты на покупку: изменение чистого дохода считается на копии состояния, до и после действия (а не по формулам «на глаз»).
export function candidates(S, tn) {
  const base = E.ips(S, tn), list = [];
  const add = (kind, id, name, price, apply, row) => {
    if (!Number.isFinite(price) || price <= 0) return;
    const T = copy(S); T.cash = 1e200; T.dia = 0;
    const r = apply(T); if (!r || !r.ok) return;
    const d = E.ips(T, tn) - base;
    if (!(d > 1e-9)) return; // нулевая и отрицательная отдача не показываются
    list.push({ kind, id, name, price, delta: d, payback: price / d, row });
  };
  const vis = E.visibleCount(S);
  C.VENTURES.forEach((v, i) => {
    if (i >= vis) return;
    add('venture', v.id, v.n, E.venturePrice(S, v, 1), (T) => G.buyVenture(T, v.id, 1), 'v:' + v.id);
    if (S.owned[v.id] > 0 && !S.mgr[v.id]) add('manager', v.id, v.n, E.managerPrice(v), (T) => G.hireManager(T, v.id), 'v:' + v.id);
    if (S.owned[v.id] > 0 && (S.staff[v.id] || 0) < C.STAFF_MAX) add('staff', v.id, v.n, E.staffPrice(S, v), (T) => G.hireStaff(T, v.id), 'v:' + v.id);
  });
  for (const u of C.UPGRADES) if (!S.ups[u.id]) add('upgrade', u.id, u.n, u.cost, (T) => G.buyUpgrade(T, u.id), 'u:' + u.id);
  for (const c of C.CITIES) if (!S.cities[c.id]) add('city', c.id, c.n, c.cost, (T) => G.buyCity(T, c.id), 'c:' + c.id);
  if (E.propUnlocked(S)) for (const p of C.PROPERTIES) if ((S.prop[p.id] || 0) < C.PROP_MAX) add('property', p.id, p.n, E.propPrice(S, p, 1), (T) => G.buyProperty(T, p.id, 1), 'p:' + p.id);
  for (const c of C.CITIES) if (S.cities[c.id]) for (const v of C.VENTURES) if (E.branchAvailable(S, v) && E.branchCount(S, c.id, v.id) < C.BRANCH_MAX) add('branch', c.id + ':' + v.id, v.n, E.branchPrice(S, c.id, v, 1), (T) => G.buyBranch(T, c.id, v.id, 1), 'b:' + c.id + ':' + v.id);
  for (const p of C.PREMIUM) { const lv = E.premiumLevel(S, p.id); if (lv < E.premiumMax() && (lv > 0 || E.premiumUnlocked(S, p))) add('premium', p.id, p.n, E.premiumNextPrice(S, p), (T) => G.buyPremium(T, p.id, lv), 'pr:' + p.id); }
  return list;
}
// Лучшая из доступных сейчас (хватает денег) по сроку окупаемости; платные варианты за алмазы и реальные деньги в список не входят
export function best(list, cash) { let b = null; for (const x of list) if (x.price <= cash && (!b || x.payback < b.payback)) b = x; return b; }

// Сравнение чистого дохода по истории. Возвращает null, пока точек мало: тогда UI пишет, когда сравнение появится.
export function trend(S, tn) {
  const need = 6;
  if (S.hist.length < need) return { ready: false, minutes: Math.ceil((need - S.hist.length) * C.HISTORY_STEP_SEC / 60) };
  const first = S.hist[0], last = E.ips(S, tn);
  if (!(first > 0)) return { ready: false, minutes: 0 };
  return { ready: true, pct: (last / first - 1) * 100, spanMin: Math.round(S.hist.length * C.HISTORY_STEP_SEC / 60) };
}
export function summary(S, tn, cand) {
  const b = E.breakdown(S, tn), src = sources(S, tn);
  return { top: src.slice(0, 3), costs: b.salaries + b.maint + b.tax, net: b.net, best: best(cand, S.cash), trend: trend(S, tn) };
}
