import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh, sanitize, encode, decode, load, save } from '../src/state.js';

const T0 = 1_800_000_000_000;
const P = (id) => C.PREMIUM.find((p) => p.id === id);
const INV = C.RANKS.findIndex((r) => r.n === 'Инвестор');
function rich(cash = 1e30) { const S = fresh(T0); S.cash = cash; S.total = C.RANKS[INV].at; S.rankIdx = INV; return S; }
const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const openCities = (S, n) => { for (const c of C.CITIES.slice(0, n)) S.cities[c.id] = 1; };

test('премиум: четыре объекта, требования, цены и расширения 60/100/160%', () => {
  assert.deepEqual(C.PREMIUM.map((p) => p.id), ['autosalon', 'hotels', 'logistics', 'velnox']);
  assert.equal(C.PREMIUM[0].rank, INV);
  assert.deepEqual(C.PREMIUM.map((p) => p.cities), [0, 3, 5, 7]);
  assert.deepEqual(C.PREMIUM.map((p) => p.hours), [20, 32, 48, 72]);
  assert.deepEqual(C.PREMIUM_EXPANSIONS.map((x) => x.cost), [0.6, 1.0, 1.6]);
  for (const p of C.PREMIUM) assert.ok(Number.isFinite(p.price) && p.price > 0);
  for (let i = 1; i < C.PREMIUM.length; i++) assert.ok(C.PREMIUM[i].price > C.PREMIUM[i - 1].price, 'цены растут от объекта к объекту');
});

test('премиум: условия открытия, чего не хватает; родной город не считается', () => {
  const S = fresh(T0); S.cash = 1e30;
  assert.deepEqual(E.premiumMissing(S, P('autosalon')), { rank: INV });
  assert.equal(G.buyPremium(S, 'autosalon').ok, false); assert.equal(S.cash, 1e30);
  S.total = C.RANKS[INV].at; S.rankIdx = INV;
  assert.deepEqual(E.premiumMissing(S, P('autosalon')), {});
  assert.deepEqual(E.premiumMissing(S, P('hotels')), { cities: 3 });
  S.cities.home = 1; assert.deepEqual(E.premiumMissing(S, P('hotels')), { cities: 3 }); // «родной город» не новый
  openCities(S, 2); assert.deepEqual(E.premiumMissing(S, P('hotels')), { cities: 1 });
  const r = G.buyPremium(S, 'hotels'); assert.equal(r.ok, false); assert.equal(r.msg, 'Нужно открыть ещё городов: {n}'); assert.equal(r.vars.n, 1);
  openCities(S, 3); assert.equal(G.buyPremium(S, 'hotels').ok, true);
  assert.deepEqual(E.premiumMissing(S, P('logistics')), { cities: 2 }); assert.deepEqual(E.premiumMissing(S, P('velnox')), { cities: 4 });
  openCities(S, 7); assert.deepEqual(E.premiumMissing(S, P('velnox')), {});
  assert.equal(G.buyPremium(S, 'nope').ok, false);
});

test('премиум: списывается точная сумма; покупка и три расширения идут по порядку', () => {
  for (const p of C.PREMIUM) {
    const S = rich(); openCities(S, 7);
    const steps = [p.price, p.price * 0.6, p.price * 1.0, p.price * 1.6];
    steps.forEach((price, i) => {
      const before = S.cash; assert.equal(E.premiumNextPrice(S, p), price);
      assert.equal(G.buyPremium(S, p.id).ok, true); assert.equal(before - S.cash, before - (before - price)); assert.equal(S.cash, before - price);
      assert.equal(E.premiumLevel(S, p.id), i + 1);
    });
    assert.equal(E.premiumNextPrice(S, p), null);
    const before = S.cash, r = G.buyPremium(S, p.id); assert.equal(r.ok, false); assert.equal(S.cash, before); assert.equal(E.premiumLevel(S, p.id), 4);
  }
});

test('премиум: не хватает денег — ничего не списывается и уровень не растёт', () => {
  const S = rich(C.PREMIUM[0].price - 1);
  assert.equal(G.buyPremium(S, 'autosalon').ok, false); assert.equal(S.cash, C.PREMIUM[0].price - 1); assert.equal(E.premiumLevel(S, 'autosalon'), 0);
});

test('премиум: повторное нажатие не дублирует покупку и не покупает расширение по ошибке', () => {
  const S = rich(); const price = C.PREMIUM[0].price;
  assert.equal(G.buyPremium(S, 'autosalon', 0).ok, true);
  const after = S.cash;
  const again = G.buyPremium(S, 'autosalon', 0); // карточка ещё показывала «уровень 0»
  assert.equal(again.ok, false); assert.equal(S.cash, after); assert.equal(E.premiumLevel(S, 'autosalon'), 1);
  assert.equal(S.cash, 1e30 - price);
  assert.equal(G.buyPremium(S, 'autosalon', 1).ok, true); assert.equal(E.premiumLevel(S, 'autosalon'), 2); // осознанная покупка расширения проходит
});

test('премиум: каждое расширение увеличивает чистую прибыль; окупаемость базового объекта равна заявленной', () => {
  for (const p of C.PREMIUM) {
    const S = fresh(T0); // без городов и улучшений: базовые налог 12% и обслуживание 5%
    const net1 = E.premiumNetAt(S, p, 1);
    assert.ok(Math.abs(p.price / net1 / 3600 - p.hours) < 1e-6, p.id + ': окупаемость ' + (p.price / net1 / 3600));
    let prev = 0; for (let lv = 1; lv <= 4; lv++) { const n = E.premiumNetAt(S, p, lv); assert.ok(n > prev); prev = n; }
    assert.equal(E.premiumNetAt(S, p, 0), 0);
    // расширения окупаются, но медленнее базового объекта
    for (let lv = 1; lv <= 3; lv++) { const cost = p.price * C.PREMIUM_EXPANSIONS[lv - 1].cost, gain = E.premiumNetAt(S, p, lv + 1) - E.premiumNetAt(S, p, lv); assert.ok(cost / gain / 3600 > p.hours); }
  }
});

test('премиум: общие множители, реклама и бусты не действуют; профильный город действует', () => {
  const S = rich(); openCities(S, 7); for (const id of ['autosalon', 'hotels', 'logistics', 'velnox']) G.buyPremium(S, id);
  const base = (T) => E.premiumNetTotal(T);
  const n0 = base(S), tn = T0;
  S.adUntil = tn + 1e9; S.boost = tn + 1e9; S.pass = tn + 1e9; S.perm = true; S.inv = 5000; S.acq = 5; S.mktUntil = tn + 1e9; S.mktMult = 5;
  for (const u of C.UPGRADES) if (u.t === 'g') S.ups[u.id] = 1;
  assert.ok(E.gmult(S, tn) > 1e3);
  assert.equal(base(S), n0 * 1); // не изменилось от множителей (налог и обслуживание те же)
  // профильный город: розница — Дубай и Мумбаи, ×CITY_SPEC за каждый
  const T = fresh(T0); const a0 = E.premiumNetAt(T, P('autosalon'), 1); T.cities.dub = 1;
  assert.ok(Math.abs(E.premiumNetAt(T, P('autosalon'), 1) / a0 - C.CITY_SPEC) < 1e-9);
  T.cities.mum = 1; assert.ok(Math.abs(E.premiumNetAt(T, P('autosalon'), 1) / a0 - C.CITY_SPEC ** 2) < 1e-9);
  T.cities.kra = 1; assert.ok(Math.abs(E.premiumNetAt(T, P('autosalon'), 1) / a0 - C.CITY_SPEC ** 2) < 1e-9); // непрофильный город не влияет
});

test('премиум: даже при всех бонусах окупаемость не сжимается до минут', () => {
  const S = rich(); openCities(S, 10); S.hq = 'lon';
  for (const u of C.UPGRADES) S.ups[u.id] = 1; // в том числе налог и обслуживание
  S.adUntil = T0 + 1e9; S.boost = T0 + 1e9; S.inv = 1e6; S.perm = true; S.pass = T0 + 1e9;
  for (const p of C.PREMIUM) {
    G.buyPremium(S, p.id);
    const hours = p.price / E.premiumNetAt(S, p, 1) / 3600;
    assert.ok(hours >= p.hours / (C.CITY_SPEC ** 2) / 1.4, p.id + ': ' + hours.toFixed(1) + ' ч'); // не короче нескольких часов
    assert.ok(hours > 5, p.id);
  }
});

test('премиум: доход и расходы попадают в финансовый отчёт, ips совпадает с отчётом', () => {
  const S = rich(); G.buyPremium(S, 'autosalon');
  const b = E.breakdown(S, T0), p = P('autosalon');
  const gross = E.premiumGrossAt(S, p, 1);
  assert.ok(close(b.gross, gross) && close(b.prem, gross));
  assert.ok(close(b.maint, gross * C.MAINT_RATE));
  assert.ok(close(b.tax, (gross - gross * C.MAINT_RATE) * C.TAX_RATE));
  assert.ok(close(b.net, E.premiumNetAt(S, p, 1)) && close(b.premNet, b.net));
  assert.ok(close(E.ips(S, T0), b.net));
  // вместе с обычными бизнесами отчёт и ips сходятся
  S.owned.cafe = 30; S.mgr.cafe = 1; S.staff.cafe = 2; S.prop.office = 3;
  const b2 = E.breakdown(S, T0); assert.ok(Math.abs(E.ips(S, T0) - b2.net) / b2.net < 1e-9);
});

test('премиум: офлайн-доход идёт по действующим правилам (50%, лимит времени)', () => {
  const S = rich(); G.buyPremium(S, 'autosalon'); S.cash = 0; S.t = T0; S.maxSeen = T0;
  const net = E.premiumNetTotal(S), hours = 3, r = G.applyOffline(S, T0 + hours * 3600e3);
  assert.ok(Math.abs(r.amount - net * hours * 3600 * C.OFFLINE_RATE) < 1e-3 * r.amount);
  const S2 = rich(); G.buyPremium(S2, 'autosalon'); S2.cash = 0; S2.t = T0; S2.maxSeen = T0;
  const r2 = G.applyOffline(S2, T0 + 100 * 3600e3); assert.ok(Math.abs(r2.amount - net * C.OFFLINE_CAP_SEC * C.OFFLINE_RATE) < 1e-3 * r2.amount); // лимит 8 часов
});

test('премиум: сохранение и загрузка, чистка мусора', () => {
  const S = rich(); openCities(S, 3); G.buyPremium(S, 'autosalon'); G.buyPremium(S, 'autosalon'); G.buyPremium(S, 'hotels');
  const S2 = sanitize(decode(encode(S)), T0); assert.deepEqual(S2.pre, { autosalon: 2, hotels: 1 }); assert.equal(S2.cash, S.cash);
  const mem = {}; const st = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.equal(save(st, S, T0), true); const L = load(st, T0 + 1000); assert.equal(L.source, 'main'); assert.deepEqual(L.state.pre, { autosalon: 2, hotels: 1 });
  const bad = sanitize({ pre: { autosalon: 99, hotels: -3, logistics: 'x', velnox: 1.9, ghost: 2 } }, T0);
  assert.deepEqual(bad.pre, { autosalon: 4, velnox: 1 });
  assert.deepEqual(sanitize({ pre: [1, 2] }, T0).pre, {}); assert.deepEqual(sanitize({ pre: null }, T0).pre, {});
});

test('премиум: старое сохранение без премиум-бизнесов грузится с прежним капиталом и бизнесами', () => {
  const old = { cash: 12345.5, run: 999, total: 5e7, owned: { cafe: 7, shop: 3 }, mgr: { cafe: 1 }, staff: {}, ups: { ad: 1 }, cities: { kra: 1 }, ach: {}, inv: 3, ipos: 1, t: T0 - 1000, maxSeen: T0 - 1000 };
  const mem = { bizEmpire: JSON.stringify({ v: 3, sum: undefined, data: '' }) };
  const S = sanitize(old, T0);
  assert.equal(S.cash, 12345.5); assert.deepEqual(S.owned, { cafe: 7, shop: 3 }); assert.deepEqual(S.pre, {}); assert.equal(S.inv, 3); assert.equal(S.cities.kra, 1);
  assert.equal(E.premiumNetTotal(S), 0); assert.ok(E.ips(S, T0) > 0);
  // и через полный путь «сохранить старым форматом без поля pre → загрузить»
  const raw = { ...fresh(T0), cash: 777, owned: { cafe: 2 } }; delete raw.pre;
  const store = { s: '' }; store.s = JSON.stringify({ v: 3, sum: (() => { let h = 0x811c9dc5; const d = JSON.stringify(raw); for (let i = 0; i < d.length; i++) { h ^= d.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); })(), data: JSON.stringify(raw) });
  const L = load({ getItem: (k) => (k === 'bizEmpire' ? store.s : null), setItem() {} }, T0);
  assert.equal(L.source, 'main'); assert.equal(L.state.cash, 777); assert.deepEqual(L.state.pre, {});
});

test('премиум: IPO продаёт премиум-бизнесы и их расширения, города остаются', () => {
  const S = rich(); openCities(S, 3); S.run = 4e12; G.buyPremium(S, 'autosalon'); G.buyPremium(S, 'autosalon'); G.buyPremium(S, 'hotels');
  assert.equal(E.premiumOwnedCount(S), 2); assert.equal(E.premiumExpansionCount(S), 1);
  const gain = E.ipoGain(S); assert.equal(G.ipo(S).ok, true);
  assert.deepEqual(S.pre, {}); assert.equal(E.premiumNetTotal(S), 0); assert.equal(S.inv, gain);
  assert.equal(E.cityCount(S), 3); // города сохраняются
  assert.equal(E.premiumOwnedCount(S), 0);
  S.cash = 1e30; assert.equal(G.buyPremium(S, 'hotels').ok, true); // после IPO можно купить заново, условия выполнены
});

test('премиум: сброс прогресса очищает премиум-бизнесы', () => {
  const S = rich(); G.buyPremium(S, 'autosalon'); const R = G.resetAll(T0, S); assert.deepEqual(R.pre, {});
});
