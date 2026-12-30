import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../src/config.js';
import * as G from '../src/game.js';
import * as TUT from '../src/tutorial.js';
import { t, setLang, detectLang, EN } from '../src/i18n.js';
import { ICON_NAMES } from '../src/icons.js';
import { SOUND_NAMES } from '../src/sound.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';

const T0 = 1_800_000_000_000;
const RU = /[А-Яа-яЁё]/;

function allKeys() {
  const keys = new Set();
  const walk = (o) => { if (typeof o === 'string') { if (RU.test(o)) keys.add(o); } else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
  for (const k of ['VENTURES', 'UPGRADES', 'CITIES', 'ACHIEVEMENTS', 'EVENTS', 'SHOP', 'SKINS', 'RANKS', 'TASK_DEFS', 'PROPERTIES', 'STOCKS', 'PREMIUM']) walk(C[k]);
  TUT.STEPS.forEach((s) => keys.add(s.text));
  for (const f of ['ui.js', 'game.js', 'market.js', 'news.js']) {
    const src = fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
    for (const m of src.matchAll(/\b(?:t|ok|no|fail)\(\s*'((?:[^'\\]|\\.)*)'/g)) if (RU.test(m[1])) keys.add(m[1].replace(/\\'/g, "'"));
    for (const m of src.matchAll(/\btext: '((?:[^'\\]|\\.)*)'/g)) if (RU.test(m[1])) keys.add(m[1]);
    for (const m of src.matchAll(/\[\['(?:daily|weekly)', '([^']+)'/g)) keys.add(m[1]);
  }
  // новые модули: все русские строковые литералы в них — тексты для игрока
  for (const f of ['north.js', 'northui.js', 'report.js', 'game.js']) {
    const src = fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
    for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (RU.test(m[1])) keys.add(m[1].replace(/\\'/g, "'"));
  }
  walk(C.NORTH_CONTRACTS); walk(C.NORTH_DECOR); walk(C.ROUTES);
  return keys;
}

test('i18n: у каждой русской фразы игры есть английский перевод', () => {
  const missing = [...allKeys()].filter((k) => !(k in EN));
  assert.deepEqual(missing, []);
});
test('i18n: в английских переводах нет кириллицы и сохранены {плейсхолдеры}', () => {
  for (const [ru, en] of Object.entries(EN)) {
    assert.ok(!RU.test(en), 'кириллица в переводе: ' + ru);
    const a = (ru.match(/\{\w+\}/g) || []).sort().join(), b = (en.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(a, b, 'плейсхолдеры не совпадают: ' + ru);
  }
});
test('i18n: t подставляет значения, переводит вложенные названия и откатывается на русский', () => {
  setLang('en');
  assert.equal(t('Менеджер нанят: {n}', { n: 'Автомойка' }), 'Manager hired: Car Wash');
  assert.equal(t('Нет такого ключа'), 'Нет такого ключа');
  assert.equal(t('Открыт филиал: {n}', { n: 5 }), 'Branch opened: 5');
  setLang('ru');
  assert.equal(t('Менеджер нанят: {n}', { n: 'Автомойка' }), 'Менеджер нанят: Автомойка');
  assert.equal(t('Купить'), 'Купить');
  assert.equal(detectLang('ru-RU'), 'ru'); assert.equal(detectLang('pl-PL'), 'pl'); assert.equal(detectLang(undefined), 'en');
});
test('иконки: у каждого бизнеса и вкладки есть значок; у звуков есть тоны', () => {
  for (const v of C.VENTURES) assert.ok(ICON_NAMES.includes(v.id), 'нет иконки ' + v.id);
  for (const n of ['t_biz', 't_fin', 't_up', 't_city', 't_goal', 't_ipo', 't_shop', 'gear']) assert.ok(ICON_NAMES.includes(n), n);
  assert.deepEqual(SOUND_NAMES.sort(), ['buy', 'click', 'error', 'ok', 'rank']);
});
test('обучение: шаги закрываются действиями игрока и не откатываются', () => {
  const S = fresh(T0);
  assert.equal(TUT.currentStep(S).k, 'work'); assert.equal(TUT.advance(S, { tab: 'biz' }), false);
  S.clicks = 5; assert.equal(TUT.advance(S, { tab: 'biz' }), true); assert.equal(TUT.currentStep(S).k, 'buy');
  S.owned.cafe = 1; S.mgr.cafe = 1; TUT.advance(S, { tab: 'biz' }); assert.equal(TUT.currentStep(S).k, 'fin');
  TUT.advance(S, { tab: 'up' }); assert.equal(TUT.currentStep(S).k, 'fin'); // чужая вкладка не засчитывается
  TUT.advance(S, { tab: 'fin' }); assert.equal(TUT.currentStep(S).k, 'up');
  TUT.advance(S, { tab: 'up' }); TUT.advance(S, { tab: 'goal' }); assert.equal(TUT.currentStep(S), null);
  S.owned = {}; assert.equal(TUT.currentStep(S), null); // прогресс назад не отматывает обучение
  TUT.restart(S); assert.equal(S.tut, 0); TUT.skip(S); assert.equal(TUT.currentStep(S), null);
});
test('настройки: язык, звук и обучение сохраняются, чистятся и переживают сброс прогресса', () => {
  const S = fresh(T0); S.lang = 'en'; S.sound = false; S.tut = 3; S.total = 5;
  const back = sanitize(decode(encode(S)), T0); assert.equal(back.lang, 'en'); assert.equal(back.sound, false); assert.equal(back.tut, 3);
  const bad = sanitize({ lang: 'xx', sound: 'no', tut: -4 }, T0); assert.equal(bad.lang, ''); assert.equal(bad.sound, true); assert.equal(bad.tut, 0);
  const R = G.resetAll(T0 + 1, S); assert.equal(R.total, 0); assert.equal(R.lang, 'en'); assert.equal(R.sound, false); assert.equal(R.tut, 3);
  assert.equal(G.resetAll(T0).lang, '');
});
test('сообщения игры содержат шаблоны и переменные для перевода', () => {
  const S = fresh(T0); S.cash = 1e6; G.buyVenture(S, 'cafe', 1);
  const r = G.hireManager(S, 'cafe'); assert.equal(r.msg, 'Менеджер нанят: {n}'); assert.equal(r.vars.n, 'Ларёк с кофе');
});
