// Проверка перед РЕЛИЗОМ 1.8: падает, если остались тестовые флаги. Запуск: node tools/release_check.mjs
import * as C from '../src/config.js';
const bad = [];
if (C.NORTH.testOpen) bad.push('NORTH.testOpen = true: окно старта должно быть по датам (openFrom/openDays)');
if (C.NORTH.qaAds) bad.push('NORTH.qaAds = true: тестовая реклама в событии');
if (C.ADMOB_TEST_ADS) bad.push('ADMOB_TEST_ADS = true: включены тестовые объявления');
if (C.BILLING_MODE !== undefined && C.BILLING_MODE === 'test') console.log('Заметка: BILLING_MODE = test (пакеты алмазов скрыты в приложении, как в 1.7.2)');
const now = Date.now(); if (C.NORTH.openFrom + C.NORTH.openDays * 864e5 < now) bad.push('Окно старта события уже закрыто: обновите NORTH.openFrom под дату публикации');
if (bad.length) { console.error('НЕ ГОТОВО К РЕЛИЗУ:\n- ' + bad.join('\n- ')); process.exit(1); }
console.log('Флаги релиза в порядке.');
