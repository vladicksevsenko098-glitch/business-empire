import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import * as M from '../src/market.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';

const T0 = 1_800_000_000_000;
const rich = () => { const S = fresh(T0); S.total = C.RANKS[C.STOCK_RANK].at; S.rankIdx = C.STOCK_RANK; S.cash = 1e9; S.stk = M.initMarket(42); return S; };

test('биржа: цены меняются только по активному времени и остаются в пределах', () => {
  const S = rich(); const p0 = { ...S.stk.p };
  assert.equal(M.tickMarket(S, 1), 0); assert.deepEqual(S.stk.p, p0);
  for (let i = 0; i < 20000; i++) { M.tickMarket(S, 5); for (const s of C.STOCKS) { const p = S.stk.p[s.id]; assert.ok(p >= s.base * C.STOCK_MIN_X - 1e-9 && p <= s.base * C.STOCK_MAX_X + 1e-9 && Number.isFinite(p)); } }
  assert.notDeepEqual(S.stk.p, p0); for (const s of C.STOCKS) assert.ok(S.stk.h[s.id].length <= C.STOCK_HISTORY);
});
test('биржа: один и тот же seed даёт одну и ту же траекторию, другой seed — другую', () => {
  const run = (seed) => { const S = rich(); S.stk = M.initMarket(seed); for (let i = 0; i < 200; i++) M.marketStep(S); return JSON.stringify(S.stk.p); };
  assert.equal(run(7), run(7)); assert.notEqual(run(7), run(8));
});
test('биржа: большой dt за один вызов не делает больше 10 шагов; время часов не влияет', () => {
  const S = rich(); assert.equal(M.tickMarket(S, 1e9), 0 + 0 || M.tickMarket(S, 0)); // dt режется до 5 секунд, шагов нет
  S.stk.acc = 0; let steps = 0; for (let i = 0; i < 100; i++) steps += M.tickMarket(S, 5); assert.equal(steps, Math.floor(500 / C.STOCK_STEP_SEC));
  const before = JSON.stringify(S.stk.p); G.trustedNow(S, T0 + 1e12); assert.equal(JSON.stringify(S.stk.p), before); // смена часов цены не двигает
});
test('биржа: закрыта до звания; покупка с наценкой, лимитом портфеля; продажа со скидкой', () => {
  const S = fresh(T0); S.cash = 1e9; assert.equal(G.buyStock(S, 'foodx', 1000, T0).ok, false);
  const R = rich(); const cap = M.portfolioCap(R, T0); assert.equal(cap, C.STOCK_CAP_MIN);
  const r = G.buyStock(R, 'foodx', 10000, T0); assert.equal(r.ok, true); assert.equal(R.cash, 1e9 - 10000);
  assert.ok(Math.abs(R.sh.foodx - 10000 / (40 * (1 + C.STOCK_SPREAD))) < 1e-9);
  const more = G.buyStock(R, 'trade', 'max', T0); assert.equal(more.ok, true); assert.ok(M.portfolioValue(R) <= cap + 1e-6);
  for (let i = 0; i < 10; i++) G.buyStock(R, 'neuro', 'max', T0); // спред оставляет крохи места: добираем до упора
  assert.equal(G.buyStock(R, 'orbit', 'max', T0).ok, false); assert.ok(M.portfolioValue(R) <= cap + 1e-6); // лимит
  const cash = R.cash, s = G.sellStock(R, 'foodx', 1); assert.equal(s.ok, true);
  assert.ok(Math.abs(R.cash - cash - 10000 / (1 + C.STOCK_SPREAD) * (1 - C.STOCK_SPREAD)) < 1e-6); assert.ok(s.profit < 0); // сразу в минус на спреде
  assert.equal(R.sh.foodx, 0); assert.equal(G.sellStock(R, 'foodx', 1).ok, false); assert.equal(G.buyStock(R, 'zzz', 1, T0).ok, false);
});
test('биржа: частичная продажа делит затраты, прибыль считается в статистику', () => {
  const S = rich(); G.buyStock(S, 'capbank', 10000, T0); S.stk.p.capbank *= 2;
  const r = G.sellStock(S, 'capbank', 0.5); assert.ok(r.profit > 0); assert.ok(Math.abs(S.basis.capbank - 5000) < 1e-9); assert.ok(S.stats.stockProfit > 0);
  assert.equal(S.stats.trades, 2); assert.equal(G.sellStock(S, 'capbank', 5).ok, true); assert.equal(S.sh.capbank, 0); // доля >1 режется до 1
});
test('биржа: дивиденды идут в доход игры и не превышают разумного; продажа не считается «заработанным»', () => {
  const S = rich(); G.buyStock(S, 'capbank', 'max', T0); const total = S.total, cash = S.cash;
  const dps = M.dividendPerSec(S); assert.ok(dps > 0); G.tick(S, 1, T0, { acc: 0 });
  assert.ok(S.cash > cash && S.total > total); const t2 = S.total; G.sellStock(S, 'capbank', 1); assert.equal(S.total, t2);
});
test('биржа: сохранение и чистка, IPO продаёт акции', () => {
  const S = rich(); G.buyStock(S, 'orbit', 5000, T0); for (let i = 0; i < 50; i++) M.marketStep(S);
  const back = sanitize(decode(encode(S)), T0); assert.deepEqual(back.stk, S.stk); assert.ok(Math.abs(back.sh.orbit - S.sh.orbit) < 1e-9);
  const bad = sanitize({ stk: { seed: 'x', acc: -3, p: { foodx: -5, trade: 1e9, steel: NaN }, h: { foodx: 'z', trade: [1, NaN, -2, 5] } }, sh: { foodx: -1, trade: 'a' }, basis: 7 }, T0);
  for (const s of C.STOCKS) { assert.ok(bad.stk.p[s.id] >= s.base * C.STOCK_MIN_X && bad.stk.p[s.id] <= s.base * C.STOCK_MAX_X); assert.ok(bad.stk.h[s.id].length >= 1); assert.equal(bad.sh[s.id], 0); assert.equal(bad.basis[s.id], 0); }
  assert.deepEqual(bad.stk.h.trade, [1, 5]); assert.equal(bad.stk.acc, 0);
  S.run = 5e6; S.total = 5e6; assert.equal(G.ipo(S).ok, true); for (const s of C.STOCKS) assert.equal(S.sh[s.id], 0);
});
test('биржа: достижения', () => {
  const S = rich(); G.checkAchievements(S); assert.ok(!S.ach.a18); G.buyStock(S, 'foodx', 100, T0); G.checkAchievements(S); assert.ok(S.ach.a18);
  S.stats.stockProfit = 2e6; G.checkAchievements(S); assert.ok(S.ach.a19);
});
// Защита от накрутки: «умный» игрок, покупающий дёшево и продающий дорого, зарабатывает не больше нескольких лимитов портфеля в игровой час
test('биржа: стратегия «купи дёшево, продай дорого» даёт ограниченную прибыль', () => {
  const S = rich(); S.cash = 1e12; S.stk = M.initMarket(99); const start = S.cash; let steps = 0;
  for (let i = 0; i < 4 * 240; i++) { // 4 часа активной игры, шаг 15 с
    M.marketStep(S); steps++;
    for (const s of C.STOCKS) { const r = S.stk.p[s.id] / s.base; if (r < 0.9) G.buyStock(S, s.id, 'max', T0); else if (r > 1.05 && S.sh[s.id] > 0) G.sellStock(S, s.id, 1); }
  }
  const gain = S.cash + M.portfolioValue(S) - start, cap = M.portfolioCap(S, T0);
  console.log('  [биржа] прибыль умной стратегии за 4 ч: ' + gain.toFixed(0) + ' при лимите портфеля ' + cap + ' (' + (gain / cap).toFixed(2) + '× лимита)');
  assert.ok(gain < cap * 6, 'слишком большая прибыль: ' + gain / cap);
});
