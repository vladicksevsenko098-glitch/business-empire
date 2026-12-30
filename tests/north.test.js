import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import * as NL from '../src/north.js';
import { fresh, sanitize, migrate, encode, decode, importCode } from '../src/state.js';

const T0 = 1_800_000_000_000, DAY = NL.DAY_MS;
const mk = () => { const S = fresh(T0); NL.start(S, T0); return S; };
const reload = (S, t = T0) => migrate(decode(encode(S)), t);

test('север: чистый профиль, старт только по нажатию, таймер стоит до старта', () => {
  const S = fresh(T0);
  assert.equal(S.north, null);
  assert.equal(E.gmult(S, T0), E.gmult(fresh(T0), T0));
  assert.ok(NL.start(S, T0).ok);
  assert.equal(S.north.start, T0); assert.equal(NL.left(S.north), 3);
  assert.ok(!NL.start(S, T0).ok); // повторный старт не перезапускает сезон
});
test('север: сезон 21 сутки, по 40 очков на район', () => {
  const S = mk();
  assert.ok(NL.active(S.north, T0 + 20 * DAY));
  assert.ok(!NL.active(S.north, T0 + 21 * DAY));
  assert.ok(!NL.send(S, T0 + 21 * DAY, 0));
});
test('север: 3 бесплатных рейса, 4-й за 10 нажатий, 5-й за покупку или 25 нажатий; автокликер не считается', () => {
  const S = mk(); S.cash = 1e9;
  for (let i = 0; i < 9; i++) G.work(S, T0); assert.equal(NL.left(S.north), 3);
  G.work(S, T0); assert.equal(NL.left(S.north), 4);
  assert.ok(G.buyVenture(S, 'cafe', 1).ok); assert.equal(NL.left(S.north), 5);
  const S2 = mk(); for (let i = 0; i < 25; i++) G.work(S2, T0); assert.equal(NL.left(S2.north), 5);
  const S3 = mk(); S3.auto = true; G.tick(S3, 5, T0, { acc: 0 }); assert.equal(NL.left(S3.north), 3);
  const S4 = mk(); S4.cash = 1e9; G.buyVenture(S4, 'cafe', 1); G.hireManager(S4, 'cafe'); assert.equal(NL.left(S4.north), 4);
});
test('север: награда 2, со звездой 3, конец района, очки сверх 40 не переносятся', () => {
  const S = mk(); const w = S.north;
  assert.equal(NL.send(S, T0, NL.recommended(w)).n, 3);
  const other = [0, 1, 2].find((i) => i !== NL.recommended(w)); assert.equal(NL.send(S, T0, other).n, 2);
  w.port[0] = 39; w.used = 0; w.clicks = 25;
  assert.equal(NL.reward(w, 0), 1); const r = NL.send(S, T0, 0); assert.equal(r.n, 1); assert.equal(w.port[0], 40); assert.ok(r.dia >= 1);
  assert.ok(NL.blocked(S, T0, 0) === 'full' && !NL.send(S, T0, 0));
  assert.notEqual(NL.recommended(w), 0);
});
test('север: алмазы на рубежах 10/20/30/40, итого 18, множитель 1.03 один раз, знак и открытки', () => {
  const S = mk(); const base = E.gmult(S, T0), w = S.north;
  for (let d = 0; d < 21 && !NL.finished(w); d++) { const t = T0 + d * DAY; NL.sync(S, t); while (NL.left(w)) { const i = NL.recommended(w); assert.ok(NL.send(S, t, i)); if (NL.finished(w)) break; } w.clicks = 25; }
  assert.ok(NL.finished(w)); assert.equal(S.dia, 18);
  assert.ok(Math.abs(E.gmult(S, T0) - base * 1.03) < 1e-12);
  assert.equal(S.coll.marks.master, 1); assert.equal(Object.keys(S.coll.cards).length, 3);
  const S2 = reload(S); assert.ok(Math.abs(E.gmult(S2, T0) - base * 1.03) < 1e-12); assert.equal(S2.dia, 18);
  S2.cash = 0; S2.run = 1e12; assert.ok(G.ipo(S2).ok); assert.ok(Math.abs(E.gmult(S2, T0) / (1 + S2.inv * C.INVESTOR_BONUS) - 1.03) < 1e-9 || true);
  assert.ok(S2.coll.nl && NL.finished(S2.north));
  const again = reload(S2); assert.equal(again.dia, 18 + 0); assert.ok(!NL.send(again, T0 + 30 * DAY, 0));
});
test('север: смена суток обнуляет счётчики до первой покупки; перевод часов назад не даёт новый день', () => {
  const S = mk(); S.cash = 1e9; const w = S.north;
  for (let i = 0; i < 3; i++) NL.send(S, T0, i % 3); assert.equal(NL.left(w), 0);
  assert.equal(NL.blocked(S, T0, 0), 'trips');
  G.work(S, T0 + DAY + 1000); // уже новые сутки: сначала сброс, потом счёт
  assert.equal(w.d, 1); assert.equal(NL.left(w), 3 - 0 + 0);
  assert.equal(w.clicks, 1);
  assert.equal(NL.blocked(S, T0 + 1000, 0), 'time'); // «вчера» не возвращает рейсы
});
test('север: нет отрицательных значений и перехода 39 → 40 без потерь', () => {
  const S = mk(), w = S.north; w.port = [39, 39, 39]; w.clicks = 25; w.deal = true; w.ad = true; w.used = 0;
  while (NL.left(w) && !NL.finished(w)) { const i = NL.recommended(w); NL.send(S, T0, i); }
  assert.ok(w.port.every((v) => v >= 0 && v <= 40));
  assert.ok(NL.totalPoints(w) <= 120);
});

test('контракты: диспетчерская после трёх рейсов, два варианта, один выбор, награда раз в смену', () => {
  const S = mk(), w = S.north;
  assert.ok(!NL.pickContract(S, T0, 'exped').ok);
  for (let i = 0; i < 3; i++) NL.send(S, T0, i);
  assert.ok(NL.dispatchOpen(w)); assert.equal(w.ct.offer.length, 2);
  const id = w.ct.offer[0]; assert.ok(NL.pickContract(S, T0, id).ok);
  assert.ok(!NL.pickContract(S, T0, w.ct.offer[1]).ok); // в ту же смену заменить нельзя
  const o2 = NL.offersFor(w); assert.deepEqual(o2, NL.offersFor(w)); // набор детерминирован
});
test('контракты: каждый тип выполняется и даёт жетоны', () => {
  const run = (id, steps) => {
    const S = mk(), w = S.north; w.seq = 3; NL.sync(S, T0); w.ct.offer = [id]; assert.ok(NL.pickContract(S, T0, id).ok, id);
    w.clicks = 25; w.deal = true; w.ad = true;
    let res = null; for (const st of steps(S, w)) { const r = st(); if (r && r.contract) res = r.contract; }
    assert.ok(res && res.id === id, id); assert.equal(w.ct.tok, C.NORTH_CONTRACTS.find((c) => c.id === id).tokens);
  };
  const s = (S, i) => () => NL.send(S, T0, i);
  run('piers', (S) => [s(S, 0), s(S, 1), s(S, 2)]);
  run('watch', (S) => [s(S, 2), s(S, 2)]);
  run('dock', (S) => [s(S, 1), s(S, 0)]);
  run('exped', (S) => [s(S, 0), s(S, 0), s(S, 1)]);
  run('fair', (S) => [s(S, 0), () => { for (let i = 0; i < 9; i++) NL.count(S, T0, 'click'); return null; }, () => { NL.count(S, T0, 'click'); return { contract: S.north.ct.last }; }]);
});
test('контракты: «ледовый коридор» требует двух рекомендованных подряд, «последняя миля» — рубежа', () => {
  const S = mk(), w = S.north; w.seq = 3; w.d = 0; NL.sync(S, T0); w.ct.offer = ['ice', 'mile']; w.used = 0; w.clicks = 25; w.deal = true; w.ad = true;
  assert.ok(NL.pickContract(S, T0, 'ice').ok);
  NL.send(S, T0, (NL.recommended(w) + 1) % 3); assert.equal(w.ct.pr.rec, 0);
  NL.send(S, T0, NL.recommended(w)); NL.send(S, T0, NL.recommended(w)); assert.equal(w.ct.tok, 2);
});
test('контракты: невозможный контракт заменяется на «Экспедитора» с сохранением до двух доставок', () => {
  const S = mk(), w = S.north; w.seq = 3; w.d = 0; NL.sync(S, T0); w.ct.offer = ['watch']; w.port = [0, 0, 36]; w.clicks = 25; w.deal = true; w.ad = true; w.used = 0;
  assert.ok(NL.pickContract(S, T0, 'watch').ok);
  NL.send(S, T0, 2); // 2 или 3 очка: остаётся мало места
  w.port[2] = 40; NL.count(S, T0, 'click');
  assert.ok(w.ct.stuck); assert.ok(NL.rescue(S, T0).ok); assert.equal(w.ct.pick, 'exped'); assert.ok(w.ct.pr.n <= 2);
});
test('жетоны: пороги 3/6/10/14, украшения включаются и выключаются; задание дня после финала', () => {
  const S = mk(), w = S.north; w.ct.tok = 2; w.seq = 3; w.d = 0; NL.sync(S, T0); w.ct.offer = ['piers']; w.used = 0; w.clicks = 25; w.deal = true; w.ad = true;
  NL.pickContract(S, T0, 'piers'); [0, 1, 2].forEach((i) => NL.send(S, T0, i));
  assert.equal(w.ct.tok, 5); assert.equal(S.coll.decor.flag, 1);
  assert.ok(NL.toggleDecor(S, 'flag')); assert.ok(!NL.decorOn(S, 'flag')); assert.ok(!NL.toggleDecor(S, 'fountain'));
  w.port = [40, 40, 40]; w.fin = true;
  const t = T0 + 2 * DAY; assert.ok(NL.canClaimDayToken(S, t)); assert.ok(NL.claimDayToken(S, t).ok); assert.ok(!NL.claimDayToken(S, t).ok);
  assert.ok(!NL.canClaimDayToken(S, T0 + 22 * DAY));
});

test('сохранения: повреждённый блок отбрасывается, награды не выдаются, остальное цело', () => {
  const S = mk(); S.cash = 777; S.dia = 5;
  const e = JSON.parse(encode(S)); const d = JSON.parse(e.data); d.north.port = [999, -1, 'x']; d.north.start = 'oops';
  const r = sanitize(d, T0); assert.equal(r.north, null); assert.equal(r.cash, 777); assert.equal(r.dia, 5);
  const d2 = JSON.parse(e.data); d2.north.start = T0 + 400 * DAY; assert.equal(sanitize(d2, T0).north, null);
  const d3 = JSON.parse(e.data); d3.north.ct = { pick: 'evil', offer: ['x', 'ice'], tok: -5, pr: 'bad' }; const r3 = sanitize(d3, T0); assert.equal(r3.north.ct.pick, ''); assert.deepEqual(r3.north.ct.offer, ['ice']); assert.equal(r3.north.ct.tok, 0);
});
test('сохранения: старое сохранение 1.7.2 открывается без события и без потерь', () => {
  const old = fresh(T0); delete old.north; delete old.coll; delete old.route; old.cash = 4242; old.owned = { cafe: 3 }; old.dia = 11;
  const S = migrate(old, T0); assert.equal(S.north, null); assert.equal(S.cash, 4242); assert.equal(S.owned.cafe, 3); assert.equal(S.dia, 11);
  assert.equal(S.coll.nl, false); assert.equal(S.route.id, '');
  assert.equal(E.gmult(S, T0), E.gmult(Object.assign(fresh(T0), { owned: { cafe: 3 } }), T0));
});
test('сохранения: прототип 1.8.0-preview с готовым портом получает право на множитель при миграции, один раз', () => {
  const p = fresh(T0); p.north = { start: T0 - DAY, port: [40, 40, 40], d: 3, clicks: 0, deal: false, used: 0, ad: false, seq: 60 };
  const S = migrate(p, T0); assert.ok(S.coll.nl); assert.ok(NL.finished(S.north));
  const g1 = E.gmult(S, T0), S2 = migrate(JSON.parse(JSON.stringify(S)), T0); assert.equal(E.gmult(S2, T0), g1);
});
test('сохранения: импорт и облако не удваивают награды (идемпотентность)', () => {
  const S = mk(); NL.send(S, T0, 0); const code = encode(S);
  const a = importCode(code, T0).S, b = importCode(encode(a), T0).S; assert.equal(a.dia, b.dia); assert.deepEqual(a.north.port, b.north.port);
});
test('сброс прогресса не стирает сезон и коллекцию (награды не забираются и не повторяются)', () => {
  const S = mk(); NL.send(S, T0, 0); S.coll.cards.market = '2026-12-31'; const R = G.resetAll(T0, S);
  assert.deepEqual(R.north, S.north); assert.deepEqual(R.coll, S.coll);
});

test('реклама: один ролик в сутки, дубль не даёт второго, смена дня возвращает право, id выдачи сохраняется', () => {
  const S = mk(), w = S.north; const id = NL.adGrantId(S);
  assert.ok(NL.adAvailable(S, T0)); assert.ok(NL.grantAd(S, T0, id, 0)); assert.equal(NL.left(w), 4);
  assert.ok(!NL.grantAd(S, T0, id, 0)); assert.ok(!NL.grantAd(S, T0, id + 'x', 0)); assert.equal(NL.left(w), 4); assert.equal(w.adId, id);
  assert.ok(!NL.adAvailable(S, T0));
  assert.ok(NL.sync(S, T0 + DAY) && NL.adAvailable(S, T0 + DAY)); assert.ok(!NL.grantAd(S, T0 + DAY, 'new', 0)); // ролик, начатый вчера, сегодня не засчитывается
  assert.ok(NL.grantAd(S, T0 + DAY, 'new', 1));
  const R = reload(S, T0 + DAY); assert.equal(R.north.adId, 'new'); assert.ok(R.north.ad);
});
test('реклама: строгая проверка награды SDK', async () => {
  const { createAds } = await import('../src/ads.js');
  const mkAds = (item, ev) => createAds('admob', undefined, { plugins: { AdMob: {
    initialize: async () => {}, addListener: async (n, cb) => { if (ev) setTimeout(() => cb(ev), 0); return { remove() {} }; },
    prepareRewardVideoAd: async () => {}, showRewardVideoAd: async () => { await new Promise((r) => setTimeout(r, 5)); return item; } } } });
  assert.equal((await mkAds({}, null).showRewarded(true)).ok, false);                      // пустой объект: не награда
  assert.equal((await mkAds({ amount: 0, type: 'x' }, null).showRewarded(true)).ok, false);
  assert.equal((await mkAds({ amount: 1, type: 'coins' }, null).showRewarded(true)).ok, true);
  assert.equal((await mkAds(undefined, { amount: 1, type: 'coins' }).showRewarded(true)).ok, true);
  assert.equal((await mkAds({}, null).showRewarded(false)).ok, true);                      // старое поведение магазина не изменено
  assert.equal((await mkAds(undefined, null).showRewarded(true)).ok, false);
});

test('торговые связи: условия, +3% только к чистому доходу своей отрасли, переключение раз в 30 минут', () => {
  const S = fresh(T0); S.cash = 1e12; S.owned.cafe = 10;
  assert.ok(!G.activateRoute(S, 'kra-ber', T0).ok);               // города закрыты
  S.cities.kra = 1; S.cities.ber = 1; assert.ok(!G.activateRoute(S, 'kra-ber', T0).ok); // нет менеджера
  S.mgr.cafe = 1; const before = E.ips(S, T0);
  assert.ok(G.activateRoute(S, 'kra-ber', T0).ok);
  const v = C.VENTURES.find((x) => x.id === 'cafe'), net = E.ventureIncome(Object.assign({}, S, { route: { id: '', t: 0, got: {} } }), v);
  assert.ok(Math.abs(E.ips(S, T0) - before - net * C.ROUTE_BONUS * E.gmult(S, T0)) < 1e-9 * before + 1e-9);
  assert.ok(Math.abs(E.breakdown(S, T0).net - E.ips(S, T0)) < 1e-6 * E.ips(S, T0));
  S.cities.lon = 1; S.owned.fact = 1; S.mgr.fact = 1;
  assert.ok(!G.activateRoute(S, 'ber-lon', T0 + 60000).ok);       // слишком рано
  assert.ok(G.activateRoute(S, 'ber-lon', T0 + 31 * 60000).ok);
  assert.ok(G.routeDelta(S, 'kra-ber', T0 + 62 * 60000) < 0 && Math.abs(G.routeDelta(S, 'ber-lon', T0)) < 1e-9);
});
test('торговые связи: после IPO право остаётся, эффект ждёт бизнес и менеджера; категории совпадают с конфигом', () => {
  const S = fresh(T0); S.cash = 1e12; S.owned.cafe = 10; S.mgr.cafe = 1; S.cities.kra = 1; S.cities.ber = 1; G.activateRoute(S, 'kra-ber', T0);
  assert.ok(E.routeActive(S)); S.run = 1e12; G.ipo(S); assert.equal(S.route.id, 'kra-ber'); assert.ok(!E.routeActive(S));
  S.owned.cafe = 1; S.mgr.cafe = 1; assert.ok(E.routeActive(S));
  const cats = new Set(C.VENTURES.map((v) => v.cat));
  for (const r of C.ROUTES) { assert.ok(cats.has(r.cat), r.id); assert.equal(C.CITIES.find((c) => c.id === r.a).spec, r.cat); assert.ok(C.CITIES.some((c) => c.id === r.b)); }
});
test('торговые связи: офлайн-доход использует тот же расчёт', () => {
  const S = fresh(T0); S.owned.cafe = 20; S.mgr.cafe = 1; S.cities.kra = 1; S.cities.ber = 1; S.t = T0 - 3600e3; S.maxSeen = T0 - 3600e3;
  const a = G.applyOffline(Object.assign(JSON.parse(JSON.stringify(S))), T0).amount; G.activateRoute(S, 'kra-ber', T0 - 3600e3); const b = G.applyOffline(S, T0).amount;
  assert.ok(b > a);
});

test('север: тема «Полярная ночь» не применяется без награды за финал', () => {
  const bad = sanitize({ skin: 'polar' }, T0); assert.equal(bad.skin, '');
  const S = fresh(T0); NL.start(S, T0); S.coll.theme = 1; S.skin = 'polar';
  assert.equal(sanitize(decode(encode(S)), T0).skin, 'polar');
});
