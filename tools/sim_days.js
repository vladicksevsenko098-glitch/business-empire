// Симулятор по дням: сколько игрок зарабатывает к 1-му, 3-му и 7-му дню при разных привычках игры.
// Запуск: node tools/sim_days.js [профиль|all] [ads]   Профили: light (2×5 мин в день), normal (4×10), active (8×15).
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh } from '../src/state.js';
import { fmt } from '../src/format.js';
import { decide } from './sim.js';

const T0 = 1_800_000_000_000;
export const PROFILES = { light: { n: 2, min: 5, cps: 2 }, normal: { n: 4, min: 10, cps: 2 }, active: { n: 8, min: 15, cps: 3 } };

export function runDays(profile, days, opts = {}) {
  const P = PROFILES[profile], S = fresh(T0), auto = { acc: 0 }, snaps = {}; let t = T0;
  const gap = (16 * 3600) / P.n; // сессии равномерно в 16 бодрствующих часах, 8 часов сна
  const events = {};
  const snap = (key) => { const tt = G.trustedNow(S, t); snaps[key] = { total: S.total, ips: E.ips(S, tt), cash: S.cash, rank: C.RANKS[E.rankIndex(S)].n, rankIdx: E.rankIndex(S), cities: E.cityCount(S), types: C.VENTURES.filter((v) => (S.owned[v.id] || 0) > 0).length, mult: E.gmult(S, tt), pre: JSON.parse(JSON.stringify(S.pre || {})), S: opts.keep ? S : undefined }; };
  const note = (k) => { if (!(k in events)) events[k] = (t - T0) / 86400e3; };
  const marks = [1, 3, 7].filter((d) => d <= days);
  const extra = (opts.marks || []).slice().sort((a, b) => a - b); // дополнительные отметки в днях (дробные), снимок после ближайшей сессии
  for (let d = 0; d < days; d++) {
    for (let s = 0; s < P.n; s++) {
      t = T0 + d * 864e5 + (7 * 3600 + s * gap) * 1000;
      G.applyOffline(S, t);
      let tn = G.trustedNow(S, t);
      if (opts.ipoAt !== undefined && d === opts.ipoAt && s === 0) { events.ipo = d; events.ipoInvestors = E.ipoGain(S); events.ipoPremium = E.premiumOwnedCount(S) + '+' + E.premiumExpansionCount(S); G.ipo(S); } // проверка сочетания IPO с остальными бонусами
      if (G.canClaimDaily(S, tn)) G.claimDaily(S, tn);
      for (let sec = 0; sec < P.min * 60; sec++) {
        t += 1000; tn = G.trustedNow(S, t);
        if (opts.ads && S.adCool <= tn && sec % 360 === 0) G.finishAd(S, tn);
        for (let c = 0; c < P.cps; c++) G.work(S, tn);
        G.tick(S, 1, tn, auto);
        if (sec % 3 === 0) decide(S, tn);
        G.checkRank(S, tn);
        if (S.pre) for (const id of Object.keys(S.pre)) if (S.pre[id] >= 1) note('pre:' + id); // первый премиум
      }
      G.checkAchievements(S); S.t = t;
      while (extra.length && (t - T0) / 864e5 >= extra[0]) snap('x' + extra.shift());
    }
    t = T0 + (d + 1) * 864e5; // конец суток
    if (marks.includes(d + 1)) { G.applyOffline(S, t - 1000); snap('d' + (d + 1)); }
  }
  return { snaps, events, S };
}

if (process.argv[1] && process.argv[1].endsWith('sim_days.js')) {
  const which = process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : Object.keys(PROFILES);
  const ads = process.argv.includes('ads');
  for (const p of which) {
    const r = runDays(p, 7, { ads });
    console.log(`\n== ${p}${ads ? ' + реклама' : ''}`);
    for (const k of ['d1', 'd3', 'd7']) { const s = r.snaps[k]; console.log(`  ${k}: заработано ${fmt(s.total)} | чистая прибыль ${fmt(s.ips, 1)}/с (за час ${fmt(s.ips * 3600)}) | звание ${s.rank} | городов ${s.cities} | видов ${s.types}/30 | множитель ×${fmt(s.mult, 1)}`); }
    console.log('  события (дни):', JSON.stringify(r.events));
  }
}
