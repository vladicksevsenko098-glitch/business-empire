import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';

const T0 = 1_800_000_000_000;
const venture = (id) => C.VENTURES.find((v) => v.id === id);

test('города: у каждого бизнеса есть отрасль, у каждого города — отрасль и эффект штаб-квартиры', () => {
  for (const v of C.VENTURES) assert.ok(C.CATS.includes(v.cat), v.id);
  for (const c of C.CITIES) { assert.ok(C.CATS.includes(c.spec), c.id); assert.ok(['tax', 'maint', 'sal', 'click', 'g'].includes(c.hq.t) && c.hq.v > 0, c.id); }
  for (const k of C.CATS) assert.ok(C.CAT_NAMES[k]);
});
test('города: отраслевой бонус ×1.5 только для своей отрасли и накапливается', () => {
  const S = fresh(T0); const cafe = venture('cafe'), fact = venture('fact');
  assert.equal(E.specMult(S, cafe), 1);
  S.cities.kra = 1; assert.equal(E.specMult(S, cafe), C.CITY_SPEC); assert.equal(E.specMult(S, fact), 1);
  S.cities.ber = 1; assert.equal(E.specMult(S, fact), C.CITY_SPEC);
  S.cities.sin = 1; S.cities.tok = 1; assert.equal(E.specMult(S, venture('it')), C.CITY_SPEC ** 2);
  S.owned.cafe = 1; S.mgr.cafe = 1; const a = E.ventureGross(S, cafe); delete S.cities.kra; assert.ok(Math.abs(a / E.ventureGross(S, cafe) - C.CITY_SPEC) < 1e-9);
});
test('штаб-квартира: первый выбор бесплатен, нужен открытый город, перенос платный', () => {
  const S = fresh(T0); S.cash = 1e9;
  assert.equal(G.setHq(S, 'dub', T0).ok, false); // город не открыт
  S.cities.dub = 1; S.cities.lon = 1; const before = S.cash;
  assert.equal(G.setHq(S, 'dub', T0).ok, true); assert.equal(S.cash, before); assert.equal(S.hq, 'dub');
  assert.equal(G.setHq(S, 'dub', T0).ok, false);
  assert.equal(G.setHq(S, 'lon', T0).ok, true); assert.ok(S.cash <= before - C.HQ_MIN);
  S.cash = 0; assert.equal(G.setHq(S, 'dub', T0).ok, false); assert.equal(S.hq, 'lon');
});
test('штаб-квартира: эффекты налога, зарплат, обслуживания, клика и общего дохода', () => {
  const S = fresh(T0); S.cities = { dub: 1, ber: 1, kra: 1, tok: 1, sin: 1 };
  S.hq = 'dub'; assert.ok(Math.abs(E.taxRate(S) - (C.TAX_RATE - 0.04)) < 1e-9);
  S.hq = 'ber'; assert.ok(Math.abs(E.salaryFactor(S) - 0.8) < 1e-9);
  S.hq = 'kra'; assert.ok(Math.abs(E.maintRate(S) - (C.MAINT_RATE - 0.02)) < 1e-9);
  const c0 = E.clickMult(S); S.hq = 'tok'; assert.equal(E.clickMult(S), c0 * 2);
  const g0 = E.gmult(S, T0); S.hq = 'sin'; assert.ok(Math.abs(E.gmult(S, T0) / g0 - 1.15) < 1e-9);
  S.hq = 'dub'; delete S.cities.dub; assert.equal(E.hqCity(S), null); assert.equal(E.taxRate(S), C.TAX_RATE); // штаб без филиала не действует
});
test('штаб-квартира: сохранение, чистка и переживание IPO', () => {
  const S = fresh(T0); S.cities.lon = 1; S.hq = 'lon'; S.total = 5e6; S.run = 5e6;
  assert.equal(sanitize(decode(encode(S)), T0).hq, 'lon');
  assert.equal(sanitize({ hq: 'lon', cities: {} }, T0).hq, ''); assert.equal(sanitize({ hq: 'zzz', cities: { zzz: 1 } }, T0).hq, '');
  assert.equal(G.ipo(S).ok, true); assert.equal(S.hq, 'lon'); assert.equal(S.cities.lon, 1);
});
test('достижения городов', () => {
  const S = fresh(T0); G.checkAchievements(S); assert.ok(!S.ach.a13);
  S.cities.kra = 1; S.hq = 'kra'; G.checkAchievements(S); assert.ok(S.ach.a13);
  for (const c of C.CITIES) S.cities[c.id] = 1; G.checkAchievements(S); assert.ok(S.ach.a12);
});
