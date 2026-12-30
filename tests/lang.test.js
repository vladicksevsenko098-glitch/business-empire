import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS } from '../src/config.js';
import { EN, keyList, translationsFor, setLang, getLang, t, detectLang, normalizeLang, pluralIndex, LANG_LIST } from '../src/i18n.js';
import { fresh, sanitize, encode, decode } from '../src/state.js';
import { fmt, fmtDur } from '../src/format.js';

const NEW = ['pl', 'uk', 'de', 'es', 'pt-BR', 'fr', 'tr', 'it'];
const CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
const ph = (s) => [...new Set([...s.matchAll(/\{(\w+)(?:\|[^|{}]*)*\}/g)].map((m) => m[1]))].sort().join(',');
const keys = keyList();

test('языки: реестр содержит ru, en и 8 новых в заданном порядке', () => {
  assert.deepEqual(LANGS.map((l) => l.code), ['ru', 'en', ...NEW]);
  assert.deepEqual(LANG_LIST.map((l) => l.name).slice(2), ['Polski', 'Українська', 'Deutsch', 'Español', 'Português (Brasil)', 'Français', 'Türkçe', 'Italiano']);
  assert.deepEqual(LANGS.slice(2).map((l) => l.event), ['Zorza polarna', 'Північне сяйво', 'Nordlicht', 'Aurora boreal', 'Aurora boreal', 'Aurores boréales', 'Kuzey Işıkları', 'Aurora boreale']);
});
test('языки: словарь каждого языка полный, без пустых строк, с теми же {плейсхолдерами}', () => {
  for (const c of NEW) {
    const a = translationsFor(c);
    assert.equal(a.length, keys.length, c + ': длина');
    a.forEach((s, i) => {
      assert.ok(typeof s === 'string' && s.trim() !== '', c + ' пусто: ' + keys[i]);
      assert.equal(ph(s), ph(EN[keys[i]]), c + ' плейсхолдеры: ' + keys[i]);
      if (c !== 'uk') assert.ok(!CYR.test(s), c + ' кириллица: ' + s);
    });
  }
  assert.ok(keys.length >= 829);
});
test('языки: перевод не равен английскому слово в слово у большинства строк (нет «пустышек»)', () => {
  for (const c of NEW) {
    const a = translationsFor(c); let same = 0;
    a.forEach((s, i) => { if (s === EN[keys[i]]) same++; });
    assert.ok(same / a.length < 0.12, c + ': слишком много непереведённых (' + same + ')');
  }
});
test('языки: коды устройства — только при первом запуске; региональные коды и запасной английский', () => {
  const map = { 'uk-UA': 'uk', 'pl-PL': 'pl', 'de-AT': 'de', 'es-MX': 'es', pt: 'pt-BR', 'pt-BR': 'pt-BR', 'pt-PT': 'pt-BR', 'fr-CA': 'fr', tr: 'tr', 'it-IT': 'it', ru: 'ru', ja: 'en', '': 'en' };
  for (const [k, v] of Object.entries(map)) assert.equal(detectLang(k), v, k);
  assert.equal(normalizeLang('uk'), 'uk');
});
test('языки: сохранение выбора, uk не сбрасывается в ru, неизвестный код чистится', () => {
  for (const c of ['ru', 'en', ...NEW]) {
    const S = fresh(1e12); S.lang = c;
    assert.equal(sanitize(decode(encode(S)), 1e12).lang, c);
  }
  assert.equal(sanitize({ lang: 'xx' }, 1e12).lang, '');
});
test('языки: подстановка, запасной английский и русский ключ', () => {
  setLang('pl'); assert.equal(t('Менеджер нанят: {n}', { n: 'X' }), 'Menedżer zatrudniony: X');
  assert.equal(t('Нет такого ключа'), 'Нет такого ключа');
  setLang('de'); assert.equal(t('Купить'), 'Kaufen');
  setLang('en');
});
test('языки: формы множественного числа ru/uk/pl на 1,2,5,11,21,22,25', () => {
  const exp = { ru: [0, 1, 2, 2, 0, 1, 2], uk: [0, 1, 2, 2, 0, 1, 2], pl: [0, 1, 2, 2, 2, 1, 2] };
  for (const c of ['ru', 'uk', 'pl']) assert.deepEqual([1, 2, 5, 11, 21, 22, 25].map((n) => pluralIndex(c, n)), exp[c], c);
  assert.equal(pluralIndex('tr', 5), 0); assert.equal(pluralIndex('fr', 1), 0); assert.equal(pluralIndex('de', 2), 1);
  setLang('en');
});
test('языки: плюрализация в словарях pl/uk (алмазы)', () => {
  const k = keys[529]; assert.ok(/\{n\|/.test(translationsFor('pl')[529]) && /\{n\|/.test(translationsFor('uk')[529]), k);
  setLang('pl'); const k2 = keys[529];
  assert.deepEqual([1, 2, 5, 12, 22].map((n) => t(k2, { n })), ['1 diament', '2 diamenty', '5 diamentów', '12 diamentów', '22 diamenty']);
  setLang('uk');
  assert.deepEqual([1, 2, 5, 11, 21].map((n) => t(k2, { n })), ['1 діамант', '2 діаманти', '5 діамантів', '11 діамантів', '21 діамант']);
  setLang('en');
});
test('языки: числа с запятой в европейских локалях и длительность через Intl', () => {
  setLang('de'); assert.equal(fmt(1.5, 2), '1,5'); setLang('en'); assert.equal(fmt(1.5, 2), '1.5');
  assert.ok(/\d/.test(fmtDur(3, 20, 'pl')) && /\d/.test(fmtDur(0, 5, 'tr')));
  assert.equal(fmtDur(1, 2, 'zz-invalid-xx', (h, m) => h + ':' + m), '1:2');
});
