import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/config.js';
import * as E from '../src/economy.js';
import * as G from '../src/game.js';
import { fresh, sanitize } from '../src/state.js';
import { createBilling } from '../src/billing.js';

const T0 = 1_800_000_000_000;

test('алмазы: начисление и трата без отрицательных значений', () => {
  const S = fresh(T0); G.addDia(S, 10); G.addDia(S, -5); G.addDia(S, NaN); assert.equal(S.dia, 10);
  assert.equal(G.spendDia(S, 11), false); assert.equal(S.dia, 10);
  assert.equal(G.spendDia(S, 4), true); assert.equal(S.dia, 6);
});

test('товары за алмазы: буст суммируется, разовые покупаются один раз', () => {
  const S = fresh(T0); S.dia = 10000;
  assert.equal(G.buyWithDiamonds(S, 'boost1', T0).ok, true);
  assert.equal(G.buyWithDiamonds(S, 'boost1', T0).ok, true);
  assert.equal(S.boost, T0 + 2 * 3600e3);
  const before = S.dia; assert.equal(G.buyWithDiamonds(S, 'perm', T0).ok, true); assert.equal(S.perm, true);
  const mid = S.dia; assert.equal(G.buyWithDiamonds(S, 'perm', T0).ok, false); assert.equal(S.dia, mid); assert.ok(before > mid);
  assert.equal(G.buyWithDiamonds(S, 'auto', T0).ok, true); assert.equal(S.auto, true);
  assert.equal(G.buyWithDiamonds(S, 'nope', T0).ok, false);
  const c = S.cash; assert.equal(G.buyWithDiamonds(S, 'cash30', T0).ok, true); assert.ok(S.cash > c);
});

test('офлайн-лимит +4 часа после покупки off4', () => {
  const S = fresh(T0); S.dia = 1000; const base = E.offlineCap(S);
  assert.equal(G.buyWithDiamonds(S, 'off4', T0).ok, true);
  assert.equal(E.offlineCap(S), base + C.OFFLINE_EXTRA_SEC); assert.equal(G.buyWithDiamonds(S, 'off4', T0).ok, false);
});

test('не хватает алмазов: ничего не списывается и не выдаётся', () => {
  const S = fresh(T0); S.dia = 1; assert.equal(G.buyWithDiamonds(S, 'perm', T0).ok, false); assert.equal(S.dia, 1); assert.equal(S.perm, false);
  assert.equal(G.buySkinWithDiamonds(S, C.SKINS[0].id).ok, false); assert.equal(S.dia, 1);
});

test('скины: покупка за алмазы, повторный выбор бесплатный', () => {
  const S = fresh(T0); const id = C.SKINS[0].id; S.dia = C.SKINS[0].dia;
  assert.equal(G.buySkinWithDiamonds(S, id).ok, true); assert.equal(S.dia, 0); assert.equal(S.skin, id);
  S.skin = ''; assert.equal(G.buySkinWithDiamonds(S, id).ok, true); assert.equal(S.skin, id); assert.equal(S.dia, 0);
});

test('пакеты: одна квитанция зачисляется один раз, пустая и короткая не принимаются', () => {
  const S = fresh(T0); const p = C.PACKS[0];
  assert.equal(G.grantPack(S, p.id, 'TEST-ABC12345').ok, true); assert.equal(S.dia, p.dia);
  assert.equal(G.grantPack(S, p.id, 'TEST-ABC12345').ok, false); assert.equal(S.dia, p.dia);
  assert.equal(G.grantPack(S, p.id, '').ok, false); assert.equal(G.grantPack(S, p.id, 'x').ok, false); assert.equal(G.grantPack(S, 'zzz', 'TEST-ABC99999').ok, false);
  for (let i = 0; i < C.MAX_RECEIPTS + 20; i++) G.grantPack(S, p.id, 'TEST-N' + String(i).padStart(6, '0'));
  assert.ok(S.rcpt.length <= C.MAX_RECEIPTS);
});

test('реклама за алмазы: дневной лимит и общая пауза', () => {
  const S = fresh(T0); let t = T0, got = 0;
  for (let i = 0; i < C.DIA_AD_PER_DAY + 3; i++) { if (G.finishAdDiamonds(S, t).ok) got++; t += C.AD_COOLDOWN_MS + 1; }
  assert.equal(got, C.DIA_AD_PER_DAY); assert.equal(S.dia, got * C.DIA_AD);
  assert.equal(G.finishAdDiamonds(S, T0 + 864e5 * 2).ok, true);
  const S2 = fresh(T0); G.finishAdDiamonds(S2, T0); assert.equal(G.finishAdDiamonds(S2, T0 + 1000).ok, false);
});

test('сброс прогресса сохраняет алмазы и покупки', () => {
  const S = fresh(T0); S.dia = 77; S.offX = true; S.perm = true; S.rcpt = ['TEST-KEEP0001']; S.skins = { a: true }; S.cash = 5e6;
  const N = G.resetAll(T0 + 1, S);
  assert.equal(N.dia, 77); assert.equal(N.offX, true); assert.equal(N.perm, true); assert.deepEqual(N.rcpt, ['TEST-KEEP0001']); assert.equal(N.cash < 5e6, true);
});

test('sanitize: испорченные поля алмазов, квитанций и дневного счётчика', () => {
  const S = sanitize({ ...fresh(T0), dia: -5, rcpt: [1, 'ok', 'TEST-12345678', 'TEST-12345678'], adDay: { key: 5, n: 'x' }, offX: 'yes' }, T0);
  assert.equal(S.dia, 0); assert.ok(Array.isArray(S.rcpt)); assert.ok(S.rcpt.every((r) => typeof r === 'string'));
  assert.equal(typeof S.adDay.n, 'number'); assert.equal(typeof S.offX, 'boolean');
  assert.equal(sanitize({ ...fresh(T0), dia: 'abc' }, T0).dia, 0);
});

test('билинг: тест выдаёт квитанцию, боевой режим отказывает', async () => {
  const b = createBilling('test'); const r = await b.purchase(C.PACKS[0].id);
  assert.equal(r.ok, true); assert.equal(r.test, true); assert.ok(r.receipt.length >= 8 && r.receipt.length <= 80);
  const r2 = await b.purchase(C.PACKS[0].id); assert.notEqual(r.receipt, r2.receipt);
  const live = await createBilling('live').purchase(C.PACKS[0].id); assert.equal(live.ok, false);
});

test('данные магазина: уникальные id, положительные цены, пакеты по возрастанию', () => {
  const ids = C.DIA_ITEMS.map((x) => x.id); assert.equal(new Set(ids).size, ids.length);
  assert.ok(C.DIA_ITEMS.every((x) => x.cost > 0)); assert.ok(C.SKINS.every((s) => s.dia > 0));
  for (let i = 1; i < C.PACKS.length; i++) assert.ok(C.PACKS[i].dia > C.PACKS[i - 1].dia);
});

test('резервная копия: экспорт и импорт возвращают тот же прогресс, мусор и подделка отклоняются', async () => {
  const { exportCode, importCode } = await import('../src/state.js');
  const S = fresh(T0); S.cash = 12345; S.dia = 9;
  const r = importCode(exportCode(S), T0); assert.equal(r.ok, true); assert.equal(r.S.cash, 12345); assert.equal(r.S.dia, 9);
  assert.equal(importCode('мусор', T0).ok, false); assert.equal(importCode('', T0).ok, false);
  const forged = JSON.parse(exportCode(S)); forged.data = forged.data.replace('12345', '99999999'); assert.equal(importCode(JSON.stringify(forged), T0).ok, false);
});

test('билинг live: без сервера отказ, покупка проходит только после серверной проверки', async () => {
  const tok = 'play-token-' + 'x'.repeat(30);
  const calls = [];
  const mkWin = (token) => ({
    getDigitalGoodsService: async () => ({ consume: async (t) => calls.push('consume:' + t) }),
    PaymentRequest: function () { this.show = async () => ({ details: { purchaseToken: token }, complete: async (r) => calls.push('complete:' + r) }); },
  });
  assert.equal((await createBilling('live', undefined, undefined, { win: mkWin(tok) }).purchase('dia50')).reason, 'not_configured');
  assert.equal((await createBilling('live', undefined, undefined, { win: {}, verify: async () => ({ ok: true }) }).purchase('dia50')).reason, 'unavailable');
  const bad = await createBilling('live', undefined, undefined, { win: mkWin(tok), verify: async () => ({ ok: false }) }).purchase('dia50');
  assert.equal(bad.reason, 'not_verified'); assert.ok(calls.includes('complete:fail')); assert.ok(!calls.some((c) => c.startsWith('consume')));
  const short = await createBilling('live', undefined, undefined, { win: mkWin('x'), verify: async () => ({ ok: true }) }).purchase('dia50');
  assert.equal(short.reason, 'no_token');
  const good = await createBilling('live', undefined, undefined, { win: mkWin(tok), verify: async (t, p) => ({ ok: t === tok && p === 'dia50' }) }).purchase('dia50');
  assert.equal(good.ok, true); assert.equal(good.receipt, tok); await good.finish(); assert.ok(calls.includes('consume:' + tok));
  const { BILLING_MODE } = await import('../src/billing.js'); assert.equal(BILLING_MODE, 'test');
});

test('реклама AdMob: награда только после просмотра, сбои не дают награды, по умолчанию тестовые блоки', async () => {
  const { createAds } = await import('../src/ads.js');
  const mk = (over = {}) => { const log = []; return { log, A: { initialize: async (o) => log.push('init:' + o.initializeForTesting), addListener: async (e, cb) => { log.push('listen:' + e); if (over.fire) setTimeout(cb, 0); return { remove: async () => log.push('removed') }; },
    prepareRewardVideoAd: async (o) => { log.push('prep:' + o.adId + ':' + o.isTesting); if (over.failPrep) throw new Error('x'); }, showRewardVideoAd: async () => { await new Promise((r) => setTimeout(r, 5)); return over.item === undefined ? null : over.item; } } }; };
  const a1 = mk({ item: { type: 'coin', amount: 1 } });
  const r1 = await createAds('admob', undefined, { plugins: { AdMob: a1.A } }).showRewarded();
  assert.equal(r1.ok, true); { const CF = await import('../src/config.js'); assert.ok(a1.log.includes('prep:' + CF.ADMOB_REWARDED_ID + ':' + (CF.ADMOB_TEST_ADS ? 'true' : 'false'))); if (CF.ADMOB_TEST_ADS) assert.ok(a1.log.includes('init:true')); else assert.ok(a1.log.includes('init:false')); } assert.ok(a1.log.includes('removed'));
  const a2 = mk({}); assert.equal((await createAds('admob', undefined, { plugins: { AdMob: a2.A } }).showRewarded()).reason, 'not_rewarded');
  const a3 = mk({ failPrep: true }); assert.equal((await createAds('admob', undefined, { plugins: { AdMob: a3.A } }).showRewarded()).reason, 'failed');
  assert.equal((await createAds('admob', undefined, { plugins: {} }).showRewarded()).reason, 'unavailable');
  assert.equal((await createAds('test', async () => {}, { plugins: null }).showRewarded()).ok, true);
});

test('билинг через плагин Android: токен проверяется сервером, при сбое сервера токен возвращается для повтора', async () => {
  const tok = 'native-token-' + 'y'.repeat(30);
  const native = { purchaseProduct: async (o) => { assert.equal(o.productType, 'inapp'); return { purchaseToken: tok }; } };
  const ok = await createBilling('live', undefined, undefined, { native, verify: async (t, p) => ({ ok: t === tok && p === 'dia130' }) }).purchase('dia130');
  assert.equal(ok.ok, true); assert.equal(ok.receipt, tok);
  const down = await createBilling('live', undefined, undefined, { native, verify: async () => { throw new Error('offline'); } }).purchase('dia130');
  assert.equal(down.ok, false); assert.equal(down.reason, 'not_verified'); assert.equal(down.token, tok); assert.equal(down.packId, 'dia130');
  const cancel = await createBilling('live', undefined, undefined, { native: { purchaseProduct: async () => { throw new Error('user'); } }, verify: async () => ({ ok: true }) }).purchase('dia130');
  assert.equal(cancel.reason, 'cancelled');
});
