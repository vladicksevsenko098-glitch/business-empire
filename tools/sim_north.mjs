// Симуляция 21 суток события без рекламы и платных покупок: сколько суток нужно до 120 очков при N рейсах в день.
// Использование: node tools/sim_north.mjs  (печатает таблицу баланса)
import * as NL from '../src/north.js';
import * as C from '../src/config.js';
import { fresh } from '../src/state.js';
const T0 = 1_800_000_000_000, DAY = NL.DAY_MS;
function run(perDay, { ad = false, contracts = true, late = 0 } = {}) {
  const S = fresh(T0); NL.start(S, T0); let day = 0, rewards = { dia: 0 }, sent = 0;
  for (day = 0; day < 21; day++) {
    const tt = T0 + day * DAY + 60e3; NL.sync(S, tt);
    if (day < late) continue;                                   // игрок пришёл позже
    // «действия игрока» для 4-го и 5-го рейса
    if (perDay >= 4) for (let i = 0; i < 10; i++) NL.count(S, tt, 'click');
    if (perDay >= 5) NL.count(S, tt, 'deal');
    if (ad && perDay >= 6) NL.grantAd(S, tt, 'sim' + day, S.north.d);
    let n = 0;
    while (n < perDay && NL.left(S.north) > 0) {
      const i = NL.recommended(S.north); const r = NL.send(S, tt, i); if (!r) break; n++; sent++;
      if (r.dia) rewards.dia += r.dia;
      if (contracts && NL.dispatchOpen(S.north)) { const c = S.north.ct; if (!c.pick && c.offer.length && c.ds !== S.north.d) NL.pickContract(S, tt, c.offer[0]); }
      if (NL.finished(S.north)) break;
    }
    if (NL.finished(S.north)) { rewards.finalDay = day + 1; break; }
  }
  return { perDay, days: rewards.finalDay || null, points: NL.totalPoints(S.north), trips: sent, dia: rewards.dia + (NL.finished(S.north) ? 0 : 0), tokens: S.north.ct.tok, nl: !!(S.coll && S.coll.nl) };
}
const rows = [];
for (const [label, p, o] of [['новичок, 3 рейса (только бесплатные)', 3, {}], ['4 рейса (+10 нажатий)', 4, {}], ['5 рейсов (+покупка)', 5, {}], ['6 рейсов (+ добровольный ролик)', 6, { ad: true }], ['5 рейсов, пришёл на 5-е сутки', 5, { late: 4 }], ['ветеран: 5 рейсов, без контрактов', 5, { contracts: false }]]) {
  const r = run(p, o); rows.push({ label, ...r });
}
console.log('Профиль | Рейсов/день | Суток до финала | Очков | Рейсов всего | Алмазов за очки | Жетонов | ×1.03');
for (const r of rows) console.log(`${r.label} | ${r.perDay} | ${r.days ?? 'не успел (21)'} | ${r.points}/120 | ${r.trips} | ${r.dia}${r.days ? ' (в т.ч. финал ' + C.NORTH_DIA_FINAL + ')' : ''} | ${r.tokens} | ${r.nl ? 'да' : 'нет'}`);
