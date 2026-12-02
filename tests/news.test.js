import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as G from '../src/game.js';
import * as M from '../src/market.js';
import * as N from '../src/news.js';
import { fresh } from '../src/state.js';

const T0 = 1_800_000_000_000;
const FX = ['cashPct', 'chance', 'gainSec', 'mkt', 'stockPct'];

test('события: не меньше 16, у каждого есть id, подсказка, два варианта; эффекты известные и в разумных пределах', () => {
  assert.ok(C.EVENTS.length >= 16); assert.equal(new Set(C.EVENTS.map((e) => e.id)).size, C.EVENTS.length);
  for (const e of C.EVENTS) {
    assert.ok(e.n && e.d && e.hint, e.id);
    for (const o of [e.a, e.b]) {
      assert.ok(o.label && o.msg, e.id); for (const k of Object.keys(o.fx)) assert.ok(FX.includes(k), e.id + ':' + k);
      if (o.fx.cashPct) assert.ok(o.fx.cashPct >= -0.3 && o.fx.cashPct <= 0, e.id);
      if (o.fx.mkt) assert.ok(o.fx.mkt[0] >= 0.5 && o.fx.mkt[0] <= 3 && o.fx.mkt[1] <= 600, e.id);
      if (o.fx.chance) assert.ok(o.msgBad, e.id);
      if (o.fx.gainSec) assert.ok(o.fx.gainSec <= 900, e.id);
    }
  }
});
test('события: требования (город, недвижимость, биржа) учитываются, повтор подряд исключён', () => {
  const S = fresh(T0); const ids = () => new Set(C.EVENTS.filter((e) => N.eventAllowed(S, e)).map((e) => e.id));
  assert.ok(!ids().has('festival') && !ids().has('realty') && !ids().has('bull'));
  S.cities.kra = 1; S.prop.studio = 1; S.total = C.RANKS[C.STOCK_RANK].at;
  assert.ok(ids().has('festival') && ids().has('realty') && ids().has('bull'));
  for (let i = 0; i < 200; i++) { const e = N.pickEvent(S, Math.random, 'audit'); assert.ok(e && e.id !== 'audit'); }
  assert.equal(N.pickEvent(S, () => 0, '').id, C.EVENTS[0].id);
});
test('события: сдвиг акций работает и не выходит за пределы; остальные эффекты применяются', () => {
  const S = fresh(T0); S.total = C.RANKS[C.STOCK_RANK].at; S.cash = 1000;
  const e = C.EVENTS.find((x) => x.id === 'bull'); const p0 = S.stk.p.neuro;
  G.applyEvent(S, e.a, T0); assert.ok(Math.abs(S.stk.p.neuro - p0 * 1.1) < 1e-9); assert.equal(S.cash, 970);
  for (let i = 0; i < 100; i++) G.applyEvent(S, e.b, T0); for (const s of C.STOCKS) assert.ok(S.stk.p[s.id] >= s.base * C.STOCK_MIN_X - 1e-9);
  const sup = C.EVENTS.find((x) => x.id === 'supplier'); G.applyEvent(S, sup.a, T0, () => 0); assert.equal(S.mktMult, 1.5); G.applyEvent(S, sup.b, T0); assert.equal(S.mktMult, 1.5);
});
test('новости: заголовки строятся из состояния, шаблоны с переменными заполнены', () => {
  const S = fresh(T0); let h = N.headlines(S, T0); assert.ok(h.length >= 1 && h.every((x) => x.text && x.vars));
  assert.ok(h.some((x) => x.text.includes('До звания')));
  S.total = C.RANKS[C.STOCK_RANK].at; S.cash = 5e5; for (let i = 0; i < 20; i++) M.marketStep(S); S.stk.p.neuro *= 1.2; S.stk.h.neuro.push(S.stk.p.neuro);
  h = N.headlines(S, T0); assert.ok(h.some((x) => x.text.startsWith('Акции')), JSON.stringify(h));
  S.bank.debt = 100; assert.ok(N.headlines(S, T0).some((x) => x.text.includes('долг')));
  S.total = 1e30; S.rankIdx = 9; assert.ok(N.headlines(S, T0).length >= 1); // последний ранг: заголовки не ломаются
  for (const x of h) for (const v of Object.values(x.vars)) assert.ok(v !== undefined && !Number.isNaN(v));
});
