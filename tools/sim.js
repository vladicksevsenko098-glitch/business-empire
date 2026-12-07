// Симулятор баланса: три стиля игры. Запуск: node tools/sim.js [часы]
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh } from '../src/state.js';
import { fmt } from '../src/format.js';

const T0 = 1_800_000_000_000;
const MARKS = [1e3, 1e6, 1e9, 1e12, 1e15, 1e18, 1e21, 1e24];

// Игрок копит на премиум-бизнес, когда цена ближайшей цели не больше N часов текущей чистой прибыли (как делает живой игрок).
// N соответствует ориентирам цен: автосалон 3 ч, отели 6 ч, логистика 12 ч, Velnox 24 ч. Пока копит, больше ничего не покупает.
const SAVE_HOURS = { autosalon: 3, hotels: 6, logistics: 12, velnox: 24 };
function premiumStep(S, tn) {
  let goal = null;
  for (const p of C.PREMIUM) {
    const nx = E.premiumNextPrice(S, p); if (nx === null || !(E.premiumLevel(S, p.id) > 0 || E.premiumUnlocked(S, p))) continue;
    if (S.cash >= nx && G.buyPremium(S, p.id).ok) return 'bought';
    if (nx <= E.ips(S, tn) * 3600 * SAVE_HOURS[p.id] && (goal === null || nx < goal)) goal = nx;
  }
  return goal !== null ? 'saving' : 'free';
}
export function decide(S, tn) { // жадный игрок: лучший доход за цену, менеджеры, улучшения, города
  if (!process.env.NOPREM) { let st = premiumStep(S, tn); while (st === 'bought') st = premiumStep(S, tn); if (st === 'saving') return; }
  for (let guard = 0; guard < 40; guard++) {
    let acted = false;
    for (const u of C.UPGRADES) if (!S.ups[u.id] && S.cash >= u.cost && G.buyUpgrade(S, u.id).ok) acted = true;
    for (const c of C.CITIES) if (!S.cities[c.id] && S.cash >= c.cost && G.buyCity(S, c.id).ok) acted = true;
    for (const v of C.VENTURES) if ((S.owned[v.id] || 0) > 0) {
      if (!S.mgr[v.id] && S.cash >= E.managerPrice(v) * 1.0 && G.hireManager(S, v.id).ok) acted = true;
      if ((S.staff[v.id] || 0) < C.STAFF_MAX && S.cash >= E.staffPrice(S, v) * 3 && G.hireStaff(S, v.id).ok) acted = true;
    }
    let best = null;
    for (const v of C.VENTURES) {
      const p = E.venturePrice(S, v, 1); if (p > S.cash) continue;
      const g = v.inc / p; if (!best || g > best.g) best = { v, g };
    }
    let bb = null; // филиалы: тот же критерий «доход за цену»
    for (const c of C.CITIES) if (S.cities[c.id]) for (const v of C.VENTURES) {
      if (!E.branchAvailable(S, v) || E.branchCount(S, c.id, v.id) >= C.BRANCH_MAX) continue;
      const p = E.branchPrice(S, c.id, v, 1); if (p > S.cash) continue;
      const g = v.inc * C.BRANCH_INC * (c.spec === v.cat ? C.BRANCH_SPEC : 1) / p; if (!bb || g > bb.g) bb = { c, v, g };
    }
    if (bb && (!best || bb.g > best.g * (process.env.NOBR ? 0 : 1)) && !process.env.NOBR && G.buyBranch(S, bb.c.id, bb.v.id, 1).ok) acted = true;
    else if (best && G.buyVenture(S, best.v.id, 1).ok) acted = true;
    if (E.propUnlocked(S)) for (const p of C.PROPERTIES) { // недвижимость: покупаем, пока окупается быстрее, чем худший бизнес из купленных
      if ((S.prop[p.id] || 0) < C.PROP_MAX && S.cash >= E.propPrice(S, p, 1) * 2 && G.buyProperty(S, p.id, 1).ok) acted = true;
    }
    if (!acted) break;
  }
}

export function simulate(style, hours, opts = {}) {
  const S = fresh(T0); const auto = { acc: 0 }; let t = T0; const end = T0 + hours * 3600e3;
  const marks = {}; const ev = {};
  const mark = (sec) => {
    for (const m of MARKS) if (!marks[m] && S.total >= m) marks[m] = sec;
    if (!ev.mgr && Object.keys(S.mgr).length) ev.mgr = sec;
    if (!ev.city && Object.keys(S.cities).length) ev.city = sec;
    if (!ev.ipo && S.run >= 1e6) ev.ipo = sec;
    if (!ev.all && C.VENTURES.every((v) => (S.owned[v.id] || 0) > 0)) ev.all = sec;
    if (!ev.last && (S.owned[C.VENTURES[C.VENTURES.length - 1].id] || 0) >= 25) ev.last = sec;
    if (S.rankIdx !== undefined && !ev.rank5 && S.rankIdx >= 4) ev.rank5 = sec;
  };
  const session = (sec, clicksPerSec) => {
    for (let s = 0; s < sec; s++) {
      t += 1000; const tn = G.trustedNow(S, t);
      for (let c = 0; c < clicksPerSec; c++) G.work(S, tn);
      G.tick(S, 1, tn, auto);
      if (s % 3 === 0) decide(S, tn);
      if (G.checkRank) G.checkRank(S, tn);
      mark((t - T0) / 1000);
    }
    G.checkAchievements(S);
  };
  if (style === 'active') { while (t < end) session(60, 3); }
  else if (style === 'casual') { // 2 минуты каждые 30 минут
    while (t < end) { G.applyOffline(S, t); session(120, 2); S.t = t; t += 28 * 60e3; }
  } else { // daily: 5 минут раз в сутки
    while (t < end) { G.applyOffline(S, t); const d = G.claimDaily ? G.claimDaily(S, G.trustedNow(S, t)) : null; session(300, 2); S.t = t; t += (86400 - 300) * 1000; }
  }
  const owned = C.VENTURES.filter((v) => (S.owned[v.id] || 0) > 0).length;
  return { S, marks, ev, owned };
}
const fmtT = (s) => (s === undefined ? '—' : s < 90 ? Math.round(s) + ' с' : s < 5400 ? Math.round(s / 60) + ' мин' : s < 172800 ? (s / 3600).toFixed(1) + ' ч' : (s / 86400).toFixed(1) + ' дн');

if (process.argv[1] && process.argv[1].endsWith('sim.js')) {
  const runs = [['active', +(process.argv[2] || 24)], ['casual', 24 * 21], ['daily', 24 * 30]];
  for (const [style, h] of runs) {
    const r = simulate(style, h);
    console.log(`\n== ${style} (${h} ч игрового времени)`);
    console.log('  отметки заработанного:', MARKS.map((m) => fmt(m) + ' → ' + fmtT(r.marks[m])).join(' | '));
    console.log('  первый менеджер:', fmtT(r.ev.mgr), '| первый город:', fmtT(r.ev.city), '| можно IPO (1 M за прогон):', fmtT(r.ev.ipo), '| бизнесов куплено видов:', r.owned + '/' + C.VENTURES.length, '| все 20 открыты:', fmtT(r.ev.all), '| последний ×25:', fmtT(r.ev.last));
    console.log('  итого заработано:', fmt(r.S.total), '| доход/с:', fmt(E.ips(r.S, r.S.maxSeen)));
  }
}
