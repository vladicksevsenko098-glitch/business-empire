import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import * as WM from '../src/worldmap.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';

const T0 = 1_800_000_000_000;
const v = (id) => C.VENTURES.find((x) => x.id === id);

test('контент: 30 бизнесов по возрастанию цены и дохода, у каждого отрасль; 10 городов с координатами', () => {
  assert.equal(C.VENTURES.length, 30); assert.equal(C.CITIES.length, 10);
  for (let i = 1; i < C.VENTURES.length; i++) { assert.ok(C.VENTURES[i].cost > C.VENTURES[i - 1].cost, C.VENTURES[i].id); assert.ok(C.VENTURES[i].inc > C.VENTURES[i - 1].inc, C.VENTURES[i].id); }
  assert.equal(new Set(C.VENTURES.map((x) => x.id)).size, 30); assert.equal(new Set(C.CITIES.map((c) => c.id)).size, 10);
  for (let i = 1; i < C.RANKS.length; i++) assert.ok(C.RANKS[i].at > C.RANKS[i - 1].at);
  for (const x of C.VENTURES) assert.ok(Number.isFinite(x.cost) && x.cost < C.MAX_NUM);
});
test('карта: каждый город попадает в видимую область, маркеры не сливаются', () => {
  const pts = C.CITIES.map((c) => ({ id: c.id, p: WM.projectCity(c) }));
  for (const { id, p } of pts) { assert.ok(p[0] >= WM.VIEW.x && p[0] <= WM.VIEW.x + WM.VIEW.w && p[1] >= WM.VIEW.y && p[1] <= WM.VIEW.y + WM.VIEW.h, id); }
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(Math.hypot(pts[i].p[0] - pts[j].p[0], pts[i].p[1] - pts[j].p[1]) >= 10, pts[i].id + '/' + pts[j].id);
  assert.match(WM.landPath(), /^M[\d.\s,L-]+Z/);
});
test('филиалы: нужен открытый город и домашний бизнес; цена растёт; максимум; деньги списываются', () => {
  const S = fresh(T0); S.cash = 1e12; const cafe = v('cafe');
  assert.equal(G.buyBranch(S, 'kra', 'cafe').ok, false); // город закрыт
  S.cities.kra = 1; assert.equal(G.buyBranch(S, 'kra', 'cafe').ok, false); // нет дома
  S.owned.cafe = 1; const p1 = E.branchPrice(S, 'kra', cafe, 1); assert.equal(p1, cafe.cost * C.BRANCH_COST_X);
  const before = S.cash; assert.equal(G.buyBranch(S, 'kra', 'cafe').ok, true); assert.equal(S.cash, before - p1); assert.equal(S.stats.branches, 1);
  assert.ok(Math.abs(E.branchPrice(S, 'kra', cafe, 1) - p1 * C.BRANCH_GROWTH) < 1e-9);
  S.cash = 1e300; for (let i = 0; i < 20; i++) G.buyBranch(S, 'kra', 'cafe'); assert.equal(E.branchCount(S, 'kra', 'cafe'), C.BRANCH_MAX);
  assert.equal(G.buyBranch(S, 'kra', 'cafe').ok, false); assert.equal(G.buyBranch(S, 'zzz', 'cafe').ok, false); assert.equal(G.buyBranch(S, 'kra', 'zzz').ok, false);
  S.cash = 0; assert.equal(G.buyBranch(S, 'ber', 'cafe').ok, false);
});
test('филиалы: доход = базовый × BRANCH_INC, в городе своей отрасли ×BRANCH_SPEC, идёт через налог и обслуживание', () => {
  const S = fresh(T0); S.cities.kra = 1; S.cities.ber = 1; S.owned.cafe = 1; S.br = { kra: { cafe: 2 }, ber: { cafe: 2 } };
  const unit = v('cafe').inc * C.INCOME_SCALE * C.BRANCH_INC; // kra — общепит (×2), ber — промышленность (×1)
  assert.ok(Math.abs(E.branchGross(S) - unit * 2 * (C.BRANCH_SPEC + 1)) < 1e-9);
  assert.ok(Math.abs(E.branchNet(S) - E.branchGross(S) * (1 - C.MAINT_RATE) * (1 - C.TAX_RATE)) < 1e-9);
  delete S.cities.ber; assert.ok(Math.abs(E.branchGross(S) - unit * 2 * C.BRANCH_SPEC) < 1e-9); // филиал в закрытом городе не работает
});
test('филиалы: отчёт о прибыли согласован с общим доходом', () => {
  const S = fresh(T0); S.cities.kra = 1; S.owned.cafe = 3; S.mgr.cafe = 1; S.staff.cafe = 2; S.br = { kra: { cafe: 4 } }; S.ups.tax1 = 1;
  const b = E.breakdown(S, T0); assert.ok(Math.abs(b.net - E.ips(S, T0)) / E.ips(S, T0) < 1e-9, b.net + ' vs ' + E.ips(S, T0));
});
test('филиалы: сохранение, чистка, IPO продаёт филиалы, достижения', () => {
  const S = fresh(T0); S.cities.kra = 1; S.owned.cafe = 1; S.cash = 1e9; G.buyBranch(S, 'kra', 'cafe'); G.checkAchievements(S); assert.ok(S.ach.a25);
  assert.deepEqual(sanitize(decode(encode(S)), T0).br, { kra: { cafe: 1 } });
  assert.deepEqual(sanitize({ br: { kra: { cafe: -2, shop: 2.9, zzz: 5 }, zzz: { cafe: 1 }, ber: 'x' } }, T0).br, { kra: { shop: 2 } });
  assert.deepEqual(sanitize({ br: { kra: { cafe: 999 } } }, T0).br, { kra: { cafe: C.BRANCH_MAX } }); assert.deepEqual(sanitize({ br: 5 }, T0).br, {});
  S.run = 5e6; S.total = 5e6; assert.equal(G.ipo(S).ok, true); assert.deepEqual(S.br, {}); assert.equal(S.cities.kra, 1);
});
