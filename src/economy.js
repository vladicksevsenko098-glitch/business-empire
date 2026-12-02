// Чистые расчёты экономики: без DOM и без побочных эффектов.
// Прибыль считается так: валовый доход − зарплаты − обслуживание = прибыль до налога; налог берётся с неё; остаток — чистая прибыль.
import * as C from './config.js';

export function milestoneMult(owned) {
  let k = 0;
  for (const m of C.MILESTONES) if (owned >= m) k++;
  return Math.pow(2, k);
}
export function achCount(S) { return C.ACHIEVEMENTS.filter((a) => S.ach[a.id]).length; }
export function cityCount(S) { return C.CITIES.filter((c) => S.cities[c.id]).length; }
export function totalOwned(S) { return C.VENTURES.reduce((n, v) => n + (S.owned[v.id] || 0), 0); }

export function rankIndex(S) {
  let i = 0;
  for (let k = 0; k < C.RANKS.length; k++) if (S.total >= C.RANKS[k].at) i = k;
  return i;
}
// Первый бизнес, который игрок ещё не видит, откроется после покупки предыдущих.
export function visibleCount(S) {
  let top = -1;
  C.VENTURES.forEach((v, i) => { if ((S.owned[v.id] || 0) > 0) top = i; });
  return Math.min(C.VENTURES.length, top + 1 + C.REVEAL_AHEAD);
}

// tn — «доверенное» время (не раньше самого позднего виденного), см. game.js
export function gmult(S, tn) {
  let m = 1;
  for (const u of C.UPGRADES) if (u.t === 'g' && S.ups[u.id]) m *= u.m;
  m *= 1 + S.inv * C.INVESTOR_BONUS;
  if (S.perm) m *= 1.5;
  if (S.boost > tn) m *= 2;
  if (S.pass > tn) m *= 1.25;
  m *= Math.pow(C.CITY_MULT, cityCount(S));
  { const c = hqCity(S); if (c && c.hq.t === 'g') m *= c.hq.v; }
  m *= 1 + C.ACH_BONUS * achCount(S);
  m *= 1 + C.RANK_BONUS * rankIndex(S);
  m *= Math.pow(C.ACQ_MULT, S.acq);
  if (S.adUntil > tn) m *= 2;
  if (S.mktUntil > tn) m *= S.mktMult;
  if (S.bank.debt > 0) m *= C.LOAN_PENALTY;
  return Math.min(m, C.MAX_NUM);
}

function sumUpgrades(S, type) { return C.UPGRADES.reduce((s, u) => s + (u.t === type && S.ups[u.id] ? u.v : 0), 0); }
// Штаб-квартира: действует, только если город открыт.
export function hqCity(S) { const c = C.CITIES.find((x) => x.id === S.hq); return c && S.cities[c.id] ? c : null; }
function hqEffect(S, type) { const c = hqCity(S); return c && c.hq.t === type ? c.hq.v : 0; }
export function taxRate(S) { return Math.max(0, C.TAX_RATE - sumUpgrades(S, 'tax') - hqEffect(S, 'tax')); }
export function maintRate(S) { return Math.max(0, C.MAINT_RATE - sumUpgrades(S, 'maint') - hqEffect(S, 'maint')); }
export function salaryFactor(S) { return Math.max(0, 1 - sumUpgrades(S, 'sal') - hqEffect(S, 'sal')); }
// Отраслевой бонус открытых городов для бизнеса v
export function specMult(S, v) {
  let m = 1;
  for (const c of C.CITIES) if (S.cities[c.id] && c.spec === v.cat) m *= C.CITY_SPEC;
  return m;
}
export function hqCost(S, tn) { return Math.max(C.HQ_MIN, ips(S, tn) * C.HQ_SEC); }

// Валовый доход бизнеса (без множителей игрока), зарплаты и чистая прибыль на единицу множителя.
export function ventureGross(S, v) {
  const o = S.owned[v.id] || 0, st = S.staff[v.id] || 0;
  return v.inc * C.INCOME_SCALE * specMult(S, v) * o * milestoneMult(o) * (S.mgr[v.id] ? 1 : C.UNMANAGED_RATE) * (1 + C.STAFF_BONUS * st);
}
export function ventureSalary(S, v) {
  const st = S.staff[v.id] || 0;
  return ventureGross(S, v) * C.STAFF_SALARY * st * salaryFactor(S);
}
export function ventureIncome(S, v) { // чистая прибыль бизнеса в секунду без общего множителя
  const gross = ventureGross(S, v);
  const profit = gross - ventureSalary(S, v) - gross * maintRate(S);
  return Math.max(0, profit) * (1 - taxRate(S));
}
// Филиалы: S.br[город][бизнес] = количество
export function branchCount(S, cityId, vid) { return (S.br[cityId] && S.br[cityId][vid]) || 0; }
export function branchTotal(S) { let n = 0; for (const c of Object.keys(S.br)) for (const v of Object.keys(S.br[c])) n += S.br[c][v]; return n; }
export function branchCityTotal(S, cityId) { return Object.values(S.br[cityId] || {}).reduce((a, b) => a + b, 0); }
export function branchPrice(S, cityId, v, n) {
  const o = branchCount(S, cityId, v.id), r = C.BRANCH_GROWTH;
  return v.cost * C.BRANCH_COST_X * Math.pow(r, o) * (Math.pow(r, n) - 1) / (r - 1);
}
export function branchAvailable(S, v) { return (S.owned[v.id] || 0) > 0; } // нужен хотя бы один дом
// валовый доход филиалов одного бизнеса во всех городах, без общего множителя
export function branchGrossFor(S, v) {
  let g = 0;
  for (const c of C.CITIES) { const n = branchCount(S, c.id, v.id); if (n && S.cities[c.id]) g += v.inc * C.INCOME_SCALE * C.BRANCH_INC * n * (c.spec === v.cat ? C.BRANCH_SPEC : 1); }
  return g;
}
export function branchGross(S) { return C.VENTURES.reduce((s, v) => s + branchGrossFor(S, v), 0); }
export function branchNet(S) { const g = branchGross(S); return g * (1 - maintRate(S)) * (1 - taxRate(S)); }
export function propCount(S) { return C.PROPERTIES.reduce((n, p) => n + (S.prop[p.id] || 0), 0); }
export function propUnlocked(S) { return rankIndex(S) >= C.PROP_RANK; }
export function propPrice(S, p, n) { const o = S.prop[p.id] || 0, r = C.PROP_GROWTH; return p.cost * Math.pow(r, o) * (Math.pow(r, n) - 1) / (r - 1); }
export function propRentBase(S) { return C.PROPERTIES.reduce((s, p) => s + p.cost * C.RENT_YIELD * (S.prop[p.id] || 0), 0); }
export function baseIncome(S) { return C.VENTURES.reduce((s, v) => s + ventureIncome(S, v), 0) + branchNet(S); }
export function ips(S, tn) { return Math.min((baseIncome(S) + propRentBase(S)) * gmult(S, tn), C.MAX_NUM); }

// Разбивка для экрана «Финансы»: всё в секунду, с учётом общего множителя.
export function breakdown(S, tn) {
  const g = gmult(S, tn);
  let gross = 0, salaries = 0;
  for (const v of C.VENTURES) { gross += ventureGross(S, v); salaries += ventureSalary(S, v); }
  gross = (gross + branchGross(S)) * g; salaries *= g;
  const maint = gross * maintRate(S);
  const profit = Math.max(0, gross - salaries - maint);
  const tax = profit * taxRate(S);
  const rent = propRentBase(S) * g;
  return { gross, salaries, maint, profit, tax, rent, net: profit - tax + rent, mult: g };
}

export function clickMult(S) {
  let m = 1;
  for (const u of C.UPGRADES) if (u.t === 'c' && S.ups[u.id]) m *= u.m;
  { const c = hqCity(S); if (c && c.hq.t === 'click') m *= c.hq.v; }
  return m;
}
export function clickValue(S, tn) { return clickMult(S) + ips(S, tn) * 0.03; }
export function venturePrice(S, v, n) {
  const o = S.owned[v.id] || 0, r = C.COST_GROWTH;
  return v.cost * Math.pow(r, o) * (Math.pow(r, n) - 1) / (r - 1);
}
export function managerPrice(v) { return v.cost * C.MANAGER_COST_X; }
export function staffPrice(S, v) { return v.cost * C.STAFF_COST_X * Math.pow(C.STAFF_COST_GROWTH, S.staff[v.id] || 0); }
export function maxAffordable(S, v) {
  let n = 0;
  while (n < 500 && venturePrice(S, v, n + 1) <= S.cash) n++;
  return n;
}
export function offlineCap(S) { return C.OFFLINE_CAP_SEC + (S.offX ? C.OFFLINE_EXTRA_SEC : 0); }
export function ipoGain(S) { return Math.floor(Math.sqrt(Math.max(0, S.run) / C.IPO_DIVISOR)); }
export function dailyAmount(S, tn, streakAfter) {
  const st = Math.max(1, Math.min(streakAfter, 7));
  return Math.max(500, ips(S, tn) * 600) * (1 + 0.2 * (st - 1)) * (S.pass > tn ? 2 : 1);
}
export function depositCap(S, tn) { return Math.max(C.DEP_MIN, ips(S, tn) * C.DEP_CAP_SEC); }
export function loanCap(S, tn) { return Math.max(C.LOAN_MIN, ips(S, tn) * C.LOAN_CAP_SEC); }
export function rankReward(S, tn) { return Math.max(C.RANK_REWARD_MIN, ips(S, tn) * C.RANK_REWARD_SEC); }
