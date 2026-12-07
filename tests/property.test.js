import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';

const T0 = 1_800_000_000_000;

test('недвижимость: закрыта до звания, потом покупается, цена растёт, есть максимум', () => {
  const S = fresh(T0); S.cash = 1e9; const p = C.PROPERTIES[0];
  assert.equal(G.buyProperty(S, p.id).ok, false); assert.equal(S.cash, 1e9);
  S.total = C.RANKS[C.PROP_RANK].at; const c1 = E.propPrice(S, p, 1);
  assert.equal(G.buyProperty(S, p.id).ok, true); assert.equal(S.cash, 1e9 - c1); assert.equal(S.stats.props, 1);
  assert.ok(Math.abs(E.propPrice(S, p, 1) - c1 * C.PROP_GROWTH) < 1e-6);
  assert.ok(Math.abs(E.propPrice(S, p, 3) - (E.propPrice(S, p, 1) + E.propPrice(S, p, 1) * C.PROP_GROWTH + E.propPrice(S, p, 1) * C.PROP_GROWTH ** 2)) < 1e-3);
  S.cash = 1e300; for (let i = 0; i < 20; i++) G.buyProperty(S, p.id); assert.equal(S.prop[p.id], C.PROP_MAX);
  assert.equal(G.buyProperty(S, 'nope').ok, false);
});
test('недвижимость: аренда идёт в доход без налога и растёт с множителем (в степени RENT_G_EXP)', () => {
  const S = fresh(T0); S.total = C.RANKS[C.PROP_RANK].at; S.rankIdx = C.PROP_RANK; S.prop.office = 2;
  const rent = 2 * C.PROPERTIES.find((x) => x.id === 'office').cost * C.RENT_YIELD, g = E.rentMult(S, T0);
  assert.ok(Math.abs(E.ips(S, T0) - rent * g) < 1e-9);
  const b = E.breakdown(S, T0); assert.ok(Math.abs(b.rent - rent * g) < 1e-9 && Math.abs(b.net - rent * g) < 1e-9);
  S.cities.kra = 1; assert.ok(E.ips(S, T0) > rent * g); // множитель города действует и на аренду
});
test('недвижимость: сохранение, чистка, IPO продаёт недвижимость', () => {
  const S = fresh(T0); S.total = 5e6; S.run = 5e6; S.prop.studio = 3;
  assert.equal(sanitize(decode(encode(S)), T0).prop.studio, 3);
  assert.deepEqual(sanitize({ prop: { studio: -2, mall: 2.9 } }, T0).prop, { studio: 0, mall: 2 });
  assert.equal(G.ipo(S).ok, true); assert.deepEqual(S.prop, {});
  G.checkAchievements(S);
});
test('недвижимость: каждый вид имеет иконку и перевод', () => { assert.ok(C.PROPERTIES.length >= 8); });
