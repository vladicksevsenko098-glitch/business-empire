import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';

const T0 = 1_800_000_000_000, H = 3600e3;

test('банк: вклад не больше лимита и не больше наличных, проценты по часам', () => {
  const S = fresh(T0); S.cash = 1e6;
  const r = G.bankDeposit(S, 'all', T0); assert.equal(r.ok, true); assert.equal(r.amount, C.DEP_MIN); assert.equal(S.cash, 1e6 - C.DEP_MIN);
  assert.equal(G.bankDeposit(S, 'all', T0).ok, false); // лимит
  G.bankAccrue(S, T0 + H); assert.ok(Math.abs(S.bank.dep - C.DEP_MIN * (1 + C.DEP_RATE)) < 1e-6);
  const w = G.bankWithdraw(S, T0 + H); assert.equal(w.ok, true); assert.equal(S.bank.dep, 0); assert.equal(G.bankWithdraw(S, T0 + H).ok, false);
});
test('банк: проценты не начисляются за время назад и ограничены 8 часами', () => {
  const S = fresh(T0); S.cash = 1e5; G.bankDeposit(S, 5000, T0);
  const d0 = S.bank.dep; G.bankAccrue(S, T0 - H); assert.equal(S.bank.dep, d0);
  G.bankAccrue(S, T0 + 1000 * H); assert.ok(Math.abs(S.bank.dep - d0 * (1 + C.DEP_RATE * C.BANK_MAX_HOURS)) < 1e-6);
});
test('банк: вклад защищён от штрафа события, наличные — нет', () => {
  const S = fresh(T0); S.cash = 1e5; G.bankDeposit(S, 5000, T0);
  G.applyEvent(S, { fx: { cashPct: -0.5 }, msg: 'x' }, T0); assert.equal(S.bank.dep, 5000); assert.equal(S.cash, 47500);
});
test('банк: кредит с комиссией, лимитом, штрафом к доходу, погашением и достижением', () => {
  const S = fresh(T0); S.owned.cafe = 1; S.mgr.cafe = 1; const g0 = E.gmult(S, T0);
  const r = G.bankBorrow(S, T0); assert.equal(r.ok, true); assert.equal(S.cash, C.LOAN_MIN); assert.ok(Math.abs(S.bank.debt - C.LOAN_MIN * (1 + C.LOAN_FEE)) < 1e-9);
  assert.ok(Math.abs(E.gmult(S, T0) - g0 * C.LOAN_PENALTY) < 1e-9);
  assert.equal(G.bankBorrow(S, T0).ok, false); // лимит исчерпан
  G.bankAccrue(S, T0 + H); assert.ok(S.bank.debt > C.LOAN_MIN * (1 + C.LOAN_FEE));
  assert.equal(G.bankRepay(S, T0 + H).ok, true); assert.ok(S.bank.debt > 0 && S.cash === 0); // денег не хватило на весь долг
  assert.equal(G.bankRepay(S, T0 + H).ok, false);
  S.cash = 1e5; G.bankRepay(S, T0 + H); assert.equal(S.bank.debt, 0); assert.equal(S.stats.repaid, 1);
  G.checkAchievements(S); assert.ok(S.ach.a15); assert.ok(Math.abs(E.gmult(S, T0) - g0 * (1 + C.ACH_BONUS)) < 1e-9); // долга нет: штраф снят
});
test('банк: IPO обнуляет вклад и долг, сохранение чистится', () => {
  const S = fresh(T0); S.cash = 1e5; S.run = 5e6; S.total = 5e6; G.bankDeposit(S, 5000, T0); G.bankBorrow(S, T0);
  const back = sanitize(decode(encode(S)), T0); assert.equal(back.bank.dep, S.bank.dep); assert.equal(back.bank.debt, S.bank.debt);
  assert.equal(G.ipo(S).ok, true); assert.equal(S.bank.dep, 0); assert.equal(S.bank.debt, 0);
  const bad = sanitize({ bank: { dep: -5, debt: 'x', t: NaN } }, T0); assert.deepEqual(bad.bank, { dep: 0, debt: 0, t: bad.t });
  assert.deepEqual(sanitize({ bank: 7 }, T0).bank.dep, 0);
});
