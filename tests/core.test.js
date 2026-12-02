import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import * as T from '../src/tasks.js';
import { fmt, fmtMult } from '../src/format.js';
import { fresh, sanitize, migrate, encode, decode, save, load } from '../src/state.js';

const T0 = 1_800_000_000_000;
const memStorage = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const venture = (id) => C.VENTURES.find((v) => v.id === id);

test('fmt: малые, большие, граничные и неверные значения', () => {
  assert.equal(fmt(0), '0'); assert.equal(fmt(999), '999'); assert.equal(fmt(12.34, 1), '12.3');
  assert.equal(fmt(1500), '1.50 K'); assert.equal(fmt(999_999), '1.00 M'); assert.equal(fmt(2.5e9), '2.50 B');
  assert.equal(fmt(2e33), '2.00 Dc'); assert.match(fmt(1e36), /e36$/);
  assert.match(fmt(1e45), /e45$/);
  assert.equal(fmt(NaN), '0'); assert.equal(fmt(Infinity), '∞'); assert.equal(fmt(-5), '-5');
  assert.equal(fmtMult(1.5), '×1.5'); assert.equal(fmtMult(1), '×1');
});

test('economy: цена пакета равна сумме отдельных покупок', () => {
  const S = fresh(T0), v = venture('shop');
  S.owned.shop = 7;
  let manual = 0; for (let i = 0; i < 10; i++) manual += v.cost * Math.pow(C.COST_GROWTH, 7 + i);
  assert.ok(Math.abs(E.venturePrice(S, v, 10) - manual) < 1e-6 * manual);
});
test('economy: бонусы за количество и менеджер', () => {
  assert.equal(E.milestoneMult(24), 1); assert.equal(E.milestoneMult(25), 2); assert.equal(E.milestoneMult(100), 8); assert.equal(E.milestoneMult(300), 32);
  const S = fresh(T0); S.owned.cafe = 10;
  const noMgr = E.ips(S, T0); S.mgr.cafe = 1; const withMgr = E.ips(S, T0);
  assert.ok(Math.abs(withMgr - 2 * noMgr) < 1e-9);
});
test('economy: персонал +20% дохода, зарплата 4% за уровень, затем обслуживание и налог', () => {
  const S = fresh(T0); S.owned.cafe = 1; S.mgr.cafe = 1; S.staff.cafe = 5;
  const gross = venture('cafe').inc * C.INCOME_SCALE * 2; // менеджер есть, персонал +100%
  const salary = gross * C.STAFF_SALARY * 5;
  const net = (gross - salary - gross * C.MAINT_RATE) * (1 - C.TAX_RATE);
  assert.ok(Math.abs(E.ventureIncome(S, venture('cafe')) - net) < 1e-9);
  const b = E.breakdown(S, T0);
  assert.ok(Math.abs(b.net - net) < 1e-9 && Math.abs(b.gross - gross) < 1e-9 && b.tax >= 0);
});
test('economy: улучшения налога и обслуживания повышают чистую прибыль', () => {
  const S = fresh(T0); S.owned.cafe = 10; S.mgr.cafe = 1; const a = E.ips(S, T0);
  const u = C.UPGRADES.find((x) => x.t === 'tax'); S.ups[u.id] = 1;
  assert.ok(E.ips(S, T0) > a); assert.ok(E.taxRate(S) < C.TAX_RATE);
  for (const x of C.UPGRADES) if (x.t === 'tax' || x.t === 'maint' || x.t === 'sal') S.ups[x.id] = 1;
  assert.ok(E.taxRate(S) >= 0 && E.maintRate(S) >= 0 && E.salaryFactor(S) >= 0);
});
test('economy: новые бизнесы открываются постепенно', () => {
  const S = fresh(T0); assert.equal(E.visibleCount(S), C.REVEAL_AHEAD);
  S.owned[C.VENTURES[3].id] = 1; assert.equal(E.visibleCount(S), 4 + C.REVEAL_AHEAD);
  S.owned[C.VENTURES[C.VENTURES.length - 1].id] = 1; assert.equal(E.visibleCount(S), C.VENTURES.length);
});
test('ранги: награда выдаётся один раз за ранг, бонус растёт', () => {
  const S = fresh(T0); assert.equal(E.rankIndex(S), 0); assert.deepEqual(G.checkRank(S, T0), []);
  S.total = C.RANKS[2].at; const got = G.checkRank(S, T0);
  assert.equal(got.length, 2); assert.equal(S.rankIdx, 2); assert.deepEqual(G.checkRank(S, T0), []);
  assert.ok(Math.abs(E.gmult(S, T0) - (1 + C.RANK_BONUS * 2)) < 1e-9);
});
test('задания: появляются с рангом, не меняются в течение дня, награда один раз', () => {
  const S = fresh(T0); assert.equal(T.ensureTasks(S, T0), false); assert.equal(S.daily.list.length, 0);
  S.total = C.RANKS[2].at; S.rankIdx = 2;
  assert.equal(T.ensureTasks(S, T0), true); assert.equal(S.daily.list.length, C.DAILY_TASKS); assert.equal(S.weekly.list.length, C.WEEKLY_TASKS);
  const before = JSON.stringify(S.daily); assert.equal(T.ensureTasks(S, T0 + 3600e3 * 2), false); assert.equal(JSON.stringify(S.daily), before);
  const task = S.daily.list[0]; assert.equal(G.claimTask(S, 'daily', 0, T0).ok, false); // ещё не выполнено
  const def = C.TASK_DEFS.find((d) => d.k === task.k);
  if (def.stat === 'total') S.total += task.target + 1; else S.stats[def.stat] = (S.stats[def.stat] || 0) + task.target; if (def.stat === 'clicks') S.clicks += task.target;
  const cash = S.cash; assert.equal(G.claimTask(S, 'daily', 0, T0).ok, true); assert.ok(S.cash > cash);
  assert.equal(G.claimTask(S, 'daily', 0, T0).ok, false);
  assert.equal(T.ensureTasks(S, T0 + 864e5 * 2), true); assert.equal(S.daily.list[0].claimed, false);
});
test('state: новые поля (задания, статистика, история) очищаются от мусора', () => {
  const S = sanitize({ daily: { key: 'd1', list: [{ k: 'nope', base: 1, target: 5 }, { k: 'earn', base: NaN, target: 5 }, { k: 'earn', base: 2, target: 5, claimed: 1 }] }, weekly: 5, hist: [1, NaN, -2, 3], stats: { bought: 'x' }, rankIdx: 2.7 }, T0);
  assert.equal(S.daily.list.length, 1); assert.equal(S.daily.list[0].claimed, true); assert.deepEqual(S.weekly, { key: '', list: [] });
  assert.deepEqual(S.hist, [1, 3]); assert.equal(S.stats.bought, 0); assert.equal(S.rankIdx, 2);
  G.sampleHistory(S, T0); assert.ok(S.hist.length <= C.HISTORY_POINTS);
});
test('economy: временные бонусы действуют только до срока', () => {
  const S = fresh(T0); S.owned.cafe = 1; S.mgr.cafe = 1; S.boost = T0 + 1000;
  assert.equal(E.gmult(S, T0), 2); assert.equal(E.gmult(S, T0 + 1001), 1);
});

test('state: sanitize убирает NaN, Infinity, минус и чужие типы', () => {
  const S = sanitize({ cash: NaN, run: -5, total: Infinity, owned: { cafe: -3, shop: 2.9 }, ups: 'x', perm: 1, mktMult: 0 }, T0);
  assert.equal(S.cash, 0); assert.equal(S.run, 0); assert.ok(Number.isFinite(S.total)); assert.equal(S.owned.cafe, 0); assert.equal(S.owned.shop, 2);
  assert.deepEqual(S.ups, {}); assert.equal(S.perm, true); assert.equal(S.mktMult, 1);
});
test('state: сохранение с контрольной суммой и защита от повреждения', () => {
  const st = memStorage(), S = fresh(T0); S.cash = 123;
  save(st, S, T0); assert.equal(load(st, T0).state.cash, 123); assert.equal(load(st, T0).source, 'main');
  S.cash = 456; save(st, S, T0 + 1000); // теперь в .bak лежит 123
  st.m[C.SAVE_KEY] = st.m[C.SAVE_KEY].replace('456', '999'); // порча файла
  const r = load(st, T0 + 2000); assert.equal(r.source, 'backup'); assert.equal(r.state.cash, 123);
  assert.throws(() => decode('{"v":3,"sum":"0","data":"{}"}'));
});
test('state: загрузка старых сохранений прототипа без потерь', () => {
  const st = memStorage();
  st.setItem('bizEmpireV2', JSON.stringify({ cash: 5000, run: 6000, total: 9000, owned: { cafe: 12 }, mgr: { cafe: 1 }, inv: 2, perm: true, t: T0 - 5000 }));
  const r = load(st, T0); assert.equal(r.source, 'legacy');
  assert.equal(r.state.cash, 5000); assert.equal(r.state.owned.cafe, 12); assert.equal(r.state.inv, 2); assert.equal(r.state.perm, true); assert.ok(r.state.maxSeen >= T0 - 5000);
  assert.equal(load(memStorage(), T0).source, 'new');
});
test('state: сохранение из более новой версии не принимается как своё', () => {
  assert.throws(() => decode(JSON.stringify({ v: 99, sum: 'x', data: '{}' })));
});

test('game: баланс не уходит в минус, покупка списывает ровно цену', () => {
  const S = fresh(T0); S.cash = 14;
  assert.equal(G.buyVenture(S, 'cafe', 1).ok, false); assert.equal(S.cash, 14);
  S.cash = 15; assert.equal(G.buyVenture(S, 'cafe', 1).ok, true); assert.ok(S.cash >= 0 && S.cash < 1e-9); assert.equal(S.owned.cafe, 1);
  assert.equal(G.spend(S, -5), false); assert.equal(G.spend(S, NaN), false); assert.ok(S.cash >= 0);
});
test('game: addCash игнорирует мусор и ограничивает максимум', () => {
  const S = fresh(T0); G.addCash(S, NaN); G.addCash(S, -10); G.addCash(S, Infinity); assert.equal(S.cash, 0);
  G.addCash(S, 1e305); assert.equal(S.cash, C.MAX_NUM); assert.ok(Number.isFinite(S.total));
});
test('game: менеджер и персонал требуют бизнес и деньги', () => {
  const S = fresh(T0); S.cash = 1e9;
  assert.equal(G.hireManager(S, 'cafe').ok, false); assert.equal(G.hireStaff(S, 'cafe').ok, false);
  S.owned.cafe = 1; assert.equal(G.hireManager(S, 'cafe').ok, true); assert.equal(G.hireManager(S, 'cafe').ok, false);
  for (let i = 0; i < 5; i++) assert.equal(G.hireStaff(S, 'cafe').ok, true);
  assert.equal(G.hireStaff(S, 'cafe').ok, false);
});
test('game: IPO сбрасывает компанию, но оставляет постоянные приобретения', () => {
  const S = fresh(T0); S.run = 4e6; S.cash = 1e6; S.owned.cafe = 9; S.cities.kra = 1; S.perm = true; S.auto = true; S.skins.sunset = 1; S.ach.a1 = 1; S.skin = 'sunset';
  assert.equal(G.ipo(S).ok, true);
  assert.equal(S.inv, 2); assert.equal(S.cash, 0); assert.deepEqual(S.owned, {});
  assert.equal(S.cities.kra, 1); assert.equal(S.perm, true); assert.equal(S.auto, true); assert.equal(S.skins.sunset, 1); assert.equal(S.ach.a1, 1);
  const S2 = fresh(T0); S2.run = 5e5; assert.equal(G.ipo(S2).ok, false);
});
test('game: ежедневная награда — один раз в день и нельзя обойти переводом часов назад', () => {
  const S = fresh(T0); let tn = G.trustedNow(S, T0);
  const r1 = G.claimDaily(S, tn); assert.equal(r1.ok, true); assert.ok(S.cash > 0);
  assert.equal(G.claimDaily(S, tn).ok, false);
  // перевели часы на сутки назад: доверенное время не уменьшается
  tn = G.trustedNow(S, T0 - 864e5); assert.equal(tn, T0); assert.equal(G.canClaimDaily(S, tn), false);
  // перевели часы вперёд на 2 дня: награда доступна, серия сбрасывается
  tn = G.trustedNow(S, T0 + 2 * 864e5); assert.equal(G.claimDaily(S, tn).ok, true); assert.equal(S.streak, 1);
  // следующий день подряд: серия растёт
  tn = G.trustedNow(S, T0 + 3 * 864e5 + 3600e3); assert.equal(G.claimDaily(S, tn).ok, true); assert.equal(S.streak, 2);
});
test('game: офлайн-доход — лимит 8 часов, 50%, при откате часов награды нет', () => {
  const S = fresh(T0); S.owned.cafe = 10; S.mgr.cafe = 1; S.t = T0; S.maxSeen = T0;
  const inc = E.ips(S, T0);
  const r = G.applyOffline(S, T0 + 20 * 3600e3);
  assert.ok(Math.abs(r.amount - inc * C.OFFLINE_CAP_SEC * 0.5) < 1e-6); assert.equal(r.rollback, false);
  const S2 = fresh(T0); S2.owned.cafe = 10; S2.t = T0; S2.maxSeen = T0 + 3600e3;
  const r2 = G.applyOffline(S2, T0 - 5 * 3600e3); assert.equal(r2.amount, 0); assert.equal(r2.rollback, true); assert.equal(S2.cash, 0);
  const S3 = fresh(T0); S3.owned.cafe = 10; S3.t = T0; assert.equal(G.applyOffline(S3, T0 + 30e3).amount, 0); // меньше минуты
});
test('game: откат часов не продлевает временные бонусы', () => {
  const S = fresh(T0); S.owned.cafe = 1; S.mgr.cafe = 1; G.grantShop(S, 'boost', T0);
  G.trustedNow(S, T0 + C.BOOST_MS + 1000); // бонус истёк
  const tn = G.trustedNow(S, T0 + 1000); // часы отмотали
  assert.equal(E.gmult(S, tn), 1);
});
test('game: события применяют эффекты', () => {
  const S = fresh(T0); S.cash = 1000;
  const [tax, boom, crisis, investor] = C.EVENTS;
  G.applyEvent(S, tax.a, T0); assert.ok(Math.abs(S.cash - 920) < 1e-9);
  G.applyEvent(S, tax.b, T0, () => 0.1); assert.ok(Math.abs(S.cash - 736) < 1e-9); // шанс сработал: −20%
  G.applyEvent(S, tax.b, T0, () => 0.9); assert.ok(Math.abs(S.cash - 736) < 1e-9);
  G.applyEvent(S, boom.a, T0); assert.equal(S.mktMult, 2); assert.equal(S.mktUntil, T0 + 180000);
  const before = S.cash; G.applyEvent(S, investor.a, T0); assert.ok(S.cash >= before + 100);
  G.applyEvent(S, crisis.b, T0); assert.equal(S.mktMult, 0.7);
});
test('game: достижения выдаются один раз', () => {
  const S = fresh(T0); S.total = 1500;
  assert.deepEqual(G.checkAchievements(S).map((a) => a.id), ['a1']); assert.equal(G.checkAchievements(S).length, 0);
  S.ipos = 1; S.acq = 1; assert.equal(G.checkAchievements(S).length, 2);
});
test('game: tick ограничивает dt и растит соперника', () => {
  const S = fresh(T0); S.owned.cafe = 10; S.mgr.cafe = 1; const auto = { acc: 0 };
  G.tick(S, 100, T0, auto); assert.ok(Math.abs(S.cash - E.ips(S, T0) * 5) < 1e-6); assert.ok(S.rival > C.RIVAL_START);
  G.tick(S, -5, T0, auto); assert.ok(S.cash > 0);
});
test('game: автоменеджер нажимает кнопку 2 раза в секунду', () => {
  const S = fresh(T0); S.auto = true; const auto = { acc: 0 }; const per = E.clickValue(S, T0);
  G.tick(S, 2, T0, auto); assert.ok(Math.abs(S.cash - per * 4) < 1e-9);
});
test('game: реклама имеет паузу, магазин выдаёт товары', () => {
  const S = fresh(T0); assert.equal(G.finishAd(S, T0).ok, true); assert.equal(G.finishAd(S, T0 + 1000).ok, false);
  assert.equal(G.finishAd(S, T0 + C.AD_COOLDOWN_MS + 1).ok, true);
  assert.equal(G.grantShop(S, 'perm', T0).ok, true); assert.equal(S.perm, true); assert.equal(G.grantShop(S, 'nope', T0).ok, false);
  assert.equal(G.grantSkin(S, 'sunset').ok, true); assert.equal(S.skin, 'sunset'); assert.equal(G.grantSkin(S, 'x').ok, false);
});

// Дымовая симуляция: «бот» покупает по лучшему отношению доход/цена в течение 6 игровых часов.
test('симуляция: 6 часов игры без NaN, отрицательных и бесконечных значений', () => {
  const S = fresh(T0); const auto = { acc: 0 }; let t = T0; const log = {};
  for (let sec = 0; sec < 6 * 3600; sec++) {
    t += 1000; const tn = G.trustedNow(S, t);
    G.work(S, tn); G.tick(S, 1, tn, auto);
    if (sec % 5 === 0) {
      let best = null;
      for (const v of C.VENTURES) { const p = E.venturePrice(S, v, 1); if (p <= S.cash) { const g = v.inc / p; if (!best || g > best.g) best = { v, g }; } }
      if (best) { G.buyVenture(S, best.v.id, 1); G.hireManager(S, best.v.id); }
      for (const u of C.UPGRADES) G.buyUpgrade(S, u.id);
      for (const c of C.CITIES) G.buyCity(S, c.id);
    }
    for (const a of G.checkAchievements(S)) log[a.id] = sec;
    for (const k of ['cash', 'run', 'total', 'rival']) assert.ok(Number.isFinite(S[k]) && S[k] >= 0, k + ' sec ' + sec);
  }
  assert.ok(S.total > 1e6, 'за 6 часов бот должен стать миллионером: ' + fmt(S.total));
  console.log('  [баланс] через 6 ч: всего заработано', fmt(S.total), ', доход/с', fmt(E.ips(S, t)), ', достижения (сек):', JSON.stringify(log));
});
