// Локализация. Ключ — русская фраза (так код читается проще); значение — перевод.
// Русский и английский — готовые словари. Остальные языки лежат в файлах lang_*.js как массивы, выровненные по порядку ключей EN
// (тест проверяет: длину, пустые значения, {плейсхолдеры}, формы множественного числа и контрольную сумму списка ключей).
// Если перевода нет, показывается английский, затем русский; тесты следят, чтобы пропусков не было.
import { LANGS } from './config.js';
import { setNumLang } from './format.js';
import { EN_NEW } from './i18n_new.js';
import { PL } from './lang_pl.js';
import { UK } from './lang_uk.js';
import { DE } from './lang_de.js';
import { ES } from './lang_es.js';
import { PT } from './lang_pt.js';
import { FR } from './lang_fr.js';
import { TR } from './lang_tr.js';
import { IT } from './lang_it.js';

let lang = 'ru';
const CODES = LANGS.map((l) => l.code);
export const LANG_LIST = LANGS;
// Приводит код языка устройства или сохранения к одному из поддерживаемых. Региональные коды: uk-UA, pl-PL, de-AT, es-MX, pt, pt-BR.
export function normalizeLang(code) {
  const c = String(code || '').trim().replace('_', '-');
  if (!c) return '';
  if (CODES.includes(c)) return c;
  const p = c.slice(0, 2).toLowerCase();
  if (p === 'pt') return 'pt-BR';
  if (p === 'be') return 'ru';
  return CODES.includes(p) ? p : '';
}
export function setLang(l) {
  lang = normalizeLang(l) || 'en'; setNumLang(lang);
  try { if (typeof document !== 'undefined') document.documentElement.lang = lang === 'pt-BR' ? 'pt-BR' : lang; } catch (e) { /* без документа */ }
}
export function getLang() { return lang; }
// Язык устройства учитывается только при первом запуске; запасной язык — английский.
export function detectLang(nav) { return normalizeLang(nav) || 'en'; }
export function langName(code) { const l = LANGS.find((x) => x.code === code); return l ? l.name : code; }

// Форма множественного числа: forms — строки «один|несколько|много» (у турецкого одна форма, у европейских две).
export function pluralIndex(code, n) {
  n = Math.abs(Math.floor(Number(n) || 0));
  const m10 = n % 10, m100 = n % 100;
  if (code === 'ru' || code === 'uk') return m10 === 1 && m100 !== 11 ? 0 : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 1 : 2);
  if (code === 'pl') return n === 1 ? 0 : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 1 : 2);
  if (code === 'tr') return 0;
  if (code === 'fr' || code === 'pt-BR') return n < 2 ? 0 : 1;
  return n === 1 ? 0 : 1; // en, de, es, it
}
const ARRAYS = { pl: PL, uk: UK, de: DE, es: ES, 'pt-BR': PT, fr: FR, tr: TR, it: IT };
let maps = null;
function mapFor(code) {
  if (!maps) maps = {};
  if (!maps[code]) {
    const arr = ARRAYS[code], keys = Object.keys(EN), m = {};
    if (arr) keys.forEach((k, i) => { if (typeof arr[i] === 'string' && arr[i] !== '') m[k] = arr[i]; });
    maps[code] = m;
  }
  return maps[code];
}
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function lookup(ru) {
  if (lang === 'ru') return ru;
  if (lang === 'en') return has(EN, ru) ? EN[ru] : ru;
  const m = mapFor(lang); return has(m, ru) ? m[ru] : (has(EN, ru) ? EN[ru] : ru);
}
export function t(ru, vars) {
  let s = lookup(ru);
  if (vars) {
    s = s.replace(/\{(\w+)((?:\|[^|{}]*)+)\}/g, (m, k, f) => { // {n|рейс|рейса|рейсов}
      if (!(k in vars)) return m;
      const forms = f.slice(1).split('|'); return forms[Math.min(pluralIndex(lang, vars[k]), forms.length - 1)];
    });
    s = s.replace(/\{(\w+)\}/g, (m, k) => {
      if (!(k in vars)) return m;
      const v = vars[k];
      return typeof v === 'string' && lang !== 'ru' && has(EN, v) ? lookup(v) : String(v);
    });
  }
  return s;
}
// Для тестов и проверок: ключи в порядке словарей
export function keyList() { return Object.keys(EN); }
export function translationsFor(code) { return ARRAYS[code] || null; }

const EN_BASE = {
  // бизнесы
  'Ларёк с кофе': 'Coffee Stand', 'Магазин у дома': 'Corner Store', 'Парикмахерская': 'Barbershop', 'Кафе-пекарня': 'Bakery Café', 'Фастфуд': 'Fast Food',
  'Автомойка': 'Car Wash', 'Мини-фабрика': 'Mini Factory', 'Автосервис': 'Auto Repair', 'IT-студия': 'IT Studio', 'Ресторан': 'Restaurant',
  'Логистическая сеть': 'Logistics Network', 'Отель': 'Hotel', 'Частный банк': 'Private Bank', 'Авиакомпания': 'Airline', 'Медиахолдинг': 'Media Group',
  'Фармацевтическая компания': 'Pharma Company', 'Космический порт': 'Spaceport', 'Энергетическая корпорация': 'Energy Corporation',
  'Робототехническая компания': 'Robotics Company', 'Глобальный холдинг': 'Global Holding',
  // улучшения
  'Реклама в городе': 'City Advertising', 'Доход всех бизнесов ×1.5': 'All business income ×1.5', 'Главный бухгалтер': 'Chief Accountant',
  'CRM и аналитика': 'CRM & Analytics', 'Доход всех бизнесов ×2': 'All business income ×2', 'Узнаваемый бренд': 'Strong Brand',
  'Выход на новые рынки': 'New Markets', 'Доход всех бизнесов ×3': 'All business income ×3',
  'Личные переговоры': 'Personal Negotiations', 'Сила кнопки «Работать» ×2': '"Work" button power ×2', 'Помощник руководителя': 'Executive Assistant',
  'Сила кнопки «Работать» ×3': '"Work" button power ×3', 'Деловой круг': 'Business Circle', 'Сила кнопки «Работать» ×5': '"Work" button power ×5',
  'Налоговый консультант': 'Tax Consultant', 'Налог на прибыль 12% → 9%': 'Profit tax 12% → 9%', 'Бережливое производство': 'Lean Operations',
  'Обслуживание 5% → 3%': 'Maintenance 5% → 3%', 'Система мотивации': 'Motivation System', 'Зарплаты персонала −50%': 'Staff salaries −50%',
  'Налоговая оптимизация': 'Tax Optimization', 'Налог на прибыль 9% → 6%': 'Profit tax 9% → 6%',
  // города
  'Краков': 'Krakow', 'Берлин': 'Berlin', 'Лондон': 'London', 'Дубай': 'Dubai', 'Токио': 'Tokyo',
  // достижения
  'Первая тысяча': 'First Thousand', 'Заработать 1 K за всё время': 'Earn 1 K in total', 'Миллионер': 'Millionaire', 'Заработать 1 M': 'Earn 1 M',
  'Миллиардер': 'Billionaire', 'Заработать 1 B': 'Earn 1 B', 'Триллионер': 'Trillionaire', 'Заработать 1 T': 'Earn 1 T',
  'Трудоголик': 'Workaholic', 'Нажать «Работать» 500 раз': 'Press "Work" 500 times', 'Сетевик': 'Networker', 'Купить 50 бизнесов всего': 'Buy 50 businesses in total',
  'Разнообразие': 'Diversity', 'Иметь все виды бизнеса': 'Own every type of business', 'Команда мечты': 'Dream Team', 'Максимальный персонал в одном бизнесе': 'Max staff in one business',
  'Путешественник': 'Traveler', 'Открыть 3 города': 'Open 3 cities', 'Биржевик': 'Stock Trader', 'Провести первое IPO': 'Complete your first IPO',
  'Поглощение': 'Takeover', 'Купить компанию соперника': "Buy the rival's company",
  // события
  'Налоговая проверка': 'Tax Audit', 'К вам пришли с проверкой. Как поступите?': 'Inspectors have arrived. What will you do?',
  'Заплатить штраф (−8% капитала)': 'Pay the fine (−8% of capital)', 'Штраф оплачен': 'Fine paid',
  'Оспорить (40% шанс потерять 20%)': 'Dispute it (40% chance to lose 20%)', 'Проверка пройдена без потерь': 'Audit passed with no losses', 'Не вышло: −20% капитала': 'Failed: −20% of capital',
  'Бум спроса': 'Demand Boom', 'В городе вспышка спроса на ваши товары.': 'Demand for your products is surging in the city.',
  'Вложиться в рекламу (−5% капитала, доход ×2 на 3 мин)': 'Invest in ads (−5% of capital, income ×2 for 3 min)', 'Доход ×2 на 3 минуты': 'Income ×2 for 3 minutes',
  'Не вкладываться (доход ×1.3 на 3 мин)': 'Skip it (income ×1.3 for 3 min)', 'Доход ×1.3 на 3 минуты': 'Income ×1.3 for 3 minutes',
  'Кризис на рынке': 'Market Crisis', 'Клиенты стали экономить.': 'Customers have started to save money.',
  'Взять кредит (+5 мин дохода сразу, доход ×0.8 на 5 мин)': 'Take a loan (+5 min of income now, income ×0.8 for 5 min)', 'Кредит получен': 'Loan received',
  'Переждать (доход ×0.7 на 2 мин)': 'Wait it out (income ×0.7 for 2 min)', 'Переживаем кризис': 'Weathering the crisis',
  'Предложение инвестора': "Investor's Offer", 'Инвестор хочет войти в долю.': 'An investor wants a stake in your company.',
  'Взять деньги (+4 мин дохода сразу)': 'Take the money (+4 min of income now)', 'Инвестиции получены': 'Investment received',
  'Отказаться (доход ×1.15 на 5 мин)': 'Decline (income ×1.15 for 5 min)', 'Работаем самостоятельно': 'Going it alone',
  // магазин
  'Деловой подъём': 'Business Boom', 'Доход ×2 на 4 часа (суммируется)': 'Income ×2 for 4 hours (stacks)', 'VIP-статус': 'VIP Status',
  'Навсегда +50% к доходу, сохраняется после IPO': 'Permanent +50% income, kept after IPO', 'Автоменеджер': 'Auto Manager',
  'Кнопка «Работать» нажимается сама, 2 раза в секунду': 'The "Work" button presses itself, twice per second', 'Бизнес-пропуск, 30 дней': 'Business Pass, 30 days',
  '+25% к доходу и двойная ежедневная награда': '+25% income and a double daily reward', 'Закат': 'Sunset', 'Фиолетовый офис': 'Violet Office', 'Лесной офис': 'Forest Office',
  // ранги
  'Новичок': 'Newcomer', 'Предприниматель': 'Entrepreneur', 'Ежедневные задания': 'Daily tasks', 'Бизнесмен': 'Businessman', 'Недельные задания': 'Weekly tasks',
  'Инвестор': 'Investor', 'Мультимиллионер': 'Multimillionaire', 'Бизнес-магнат': 'Business Tycoon', 'Владелец мировой империи': 'Ruler of a Global Empire',
  // задания
  'Заработать капитал': 'Earn capital', 'Нажать «Работать»': 'Press "Work"', 'Купить бизнесы': 'Buy businesses', 'Нанять менеджеров и персонал': 'Hire managers and staff',
  'Принять решения по событиям': 'Resolve market events', 'Закрыть сделки с крупными клиентами': 'Close deals with big clients',
  // сообщения игры
  'Нечего покупать': 'Nothing to buy', 'Не хватает денег': 'Not enough money', 'Менеджер недоступен': 'Manager unavailable', 'Менеджер нанят: {n}': 'Manager hired: {n}',
  'Персонал недоступен': 'Staff unavailable', 'Уже куплено': 'Already purchased', 'Уже открыт': 'Already opened', 'Открыт филиал: {n}': 'Branch opened: {n}',
  'Нужно заработать 1 M': 'Earn 1 M first', 'IPO! Получено инвесторов: {n}': 'IPO! Investors gained: {n}', 'Омега поглощена! Доход ×1.3 навсегда': 'Omega acquired! Income ×1.3 forever',
  'Награда уже получена': 'Reward already claimed', 'Награда: +': 'Reward: +', 'Деловой подъём активирован': 'Business Boom activated', 'VIP-статус активирован': 'VIP status activated',
  'Автоменеджер нанят': 'Auto Manager hired', 'Бизнес-пропуск активирован на 30 дней': 'Business Pass activated for 30 days', 'Неизвестный товар': 'Unknown item',
  'Неизвестный скин': 'Unknown skin', 'Скин применён': 'Skin applied', 'Реклама ещё недоступна': 'Ad not available yet', 'Награда получена: доход ×2 на 30 минут': 'Reward received: income ×2 for 30 minutes',
  'Задание уже получено': 'Task already claimed', 'Задание ещё не выполнено': 'Task not completed yet', 'Награда за задание: +': 'Task reward: +',
  // интерфейс
  'Бизнес-империя': 'Business Empire', 'Капитал': 'Capital', 'Звание': 'Rank', '/ сек': '/ sec', 'множитель': 'multiplier', 'Работать': 'Work', 'Настройки': 'Settings', 'Разделы игры': 'Game sections',
  'Бизнесы': 'Firms', 'Финансы': 'Finance', 'Развитие': 'Upgrades', 'Города': 'Cities', 'Цели': 'Goals', 'IPO': 'IPO', 'Магазин': 'Shop',
  'Покупка:': 'Buy:', 'Макс': 'Max', 'Без менеджера бизнес даёт 50% дохода. Доход показан чистый: после зарплат, обслуживания и налога': 'Without a manager a business earns 50% of its income. Income shown is net: after salaries, maintenance and tax',
  'Куплено:': 'Owned:', '/сек': '/sec', 'Ещё бизнесов: {n}. Новые откроются, когда вы купите самые дорогие из доступных.': '{n} more businesses to unlock. They appear as you buy the most expensive ones available.',
  'Все бизнесы открыты.': 'All businesses unlocked.', 'До ×2 дохода: ещё {n}': '{n} more until ×2 income', 'Все бонусы получены': 'All bonuses earned', 'Купить': 'Buy',
  'Менеджер нанят': 'Manager hired', 'Нанять менеджера': 'Hire manager', 'Персонал: максимум': 'Staff: max', 'Персонал': 'Staff', '+20% дохода, зарплата 4%': '+20% income, 4% salary',
  'Отчёт о прибыли (в секунду)': 'Profit report (per second)', 'Динамика чистой прибыли': 'Net profit trend', 'График чистой прибыли': 'Net profit chart', 'Точка каждые {n} с.': 'One point every {n} s.',
  'Статистика': 'Statistics', 'Валовый доход': 'Gross income', 'Зарплаты персонала': 'Staff salaries', 'Обслуживание': 'Maintenance', 'Налог': 'Tax', 'Чистая прибыль': 'Net profit',
  'Расходы и налог снижаются улучшениями. Общий множитель:': 'Costs and tax are reduced by upgrades. Total multiplier:', 'Заработано за всё время': 'Earned all time', 'Заработано в этой компании': 'Earned in this company',
  'Куплено бизнесов': 'Businesses bought', 'Нанято сотрудников': 'Staff hired', 'Нажатий «Работать»': '"Work" presses', 'Решений по событиям': 'Event decisions', 'IPO проведено': 'IPOs completed',
  'Куплено': 'Purchased', 'Открыт': 'Opened', 'Открыть': 'Open', 'Каждый новый город даёт ×1.25 к доходу всех бизнесов. Города сохраняются после IPO.': 'Each new city gives ×1.25 income to all businesses. Cities are kept after IPO.',
  'Филиал:': 'Branch:', 'Доход всех бизнесов ×1.25': 'All business income ×1.25',
  'Ежедневная награда': 'Daily reward', 'Забрать': 'Claim', 'Соперник: Корпорация «Омега»': 'Rival: Omega Corporation', 'Конкурент растёт вслед за вами. Поглотите его, и ваш доход вырастет ×1.3 навсегда.': 'The rival grows as you grow. Acquire it and your income rises ×1.3 forever.',
  'Вы': 'You', 'Омега': 'Omega', 'Поглотить': 'Acquire', 'Задания дня': 'Daily tasks', 'Задания недели': 'Weekly tasks', 'Откроются со званием «{r}» ({n} заработано).': 'Unlocks at rank "{r}" ({n} earned).',
  'Получено': 'Claimed', 'В процессе': 'In progress', 'Достижения (каждое +2% к доходу навсегда)': 'Achievements (each +2% income forever)', 'Серия дней:': 'Day streak:', 'Сегодня:': 'Today:',
  '(двойная с пропуском)': '(doubled with the pass)', 'Награда получена. Возвращайтесь завтра: серия': 'Reward claimed. Come back tomorrow: streak', 'Поглотить за': 'Acquire for', 'уже:': 'so far:',
  'Выход на биржу (IPO)': 'Initial Public Offering (IPO)', 'Продайте компанию и начните заново с инвесторами. Каждый инвестор даёт +2% к доходу навсегда. Города, достижения, VIP, пропуск и скины сохраняются.': 'Sell the company and start over with investors. Each investor gives +2% income forever. Cities, achievements, VIP, pass and skins are kept.',
  'Инвесторов сейчас:': 'Investors now:', 'IPO проведено:': 'IPOs completed:', 'Заработано в этой компании:': 'Earned in this company:', 'Вы получите инвесторов:': 'Investors you will get:', '(первый нужен за 1 M)': '(the first needs 1 M)', 'Провести IPO': 'Go public',
  'Покупки поддерживают разработку игры. Спасибо!': 'Purchases support the development of the game. Thank you!', 'Демо-режим.': 'Demo mode.',
  'Оплата пока не подключена, товары выдаются бесплатно, чтобы вы могли оценить магазин.': 'Payments are not connected yet; items are free so you can try the shop.',
  'оплатить': 'pay', 'демо': 'demo', 'Ссылка на оплату не настроена': 'Payment link is not set up', 'Бесплатно': 'Free', 'Реклама за награду': 'Rewarded ad',
  'Доход ×2 на 30 минут. Ролик имитируется таймером на 5 секунд.': 'Income ×2 for 30 minutes. The ad is simulated by a 5-second timer.', 'Бонусы': 'Boosts', 'Оформление офиса': 'Office style',
  'Классика': 'Classic', 'Стандартные цвета': 'Default colors', 'Выбрать': 'Select', 'Выбрано': 'Selected', 'Другой акцентный цвет игры': 'A different accent color for the game', 'Поддержать автора': 'Support the author',
  'Угостить автора кофе': 'Buy the author a coffee', 'Любая сумма. Спасибо, что играете!': 'Any amount. Thanks for playing!', 'любая': 'any', 'Спасибо за поддержку!': 'Thank you for your support!',
  'Активно: ещё {n} мин': 'Active: {n} min left', 'Следующий ролик через {n} мин': 'Next ad in {n} min', 'Ролик: {n} с': 'Ad: {n} s', 'Смотреть': 'Watch',
  'Осталось: {h} ч {m} мин': 'Left: {h} h {m} min', 'Активно': 'Active', 'Осталось дней: {n}': 'Days left: {n}',
  'Язык': 'Language', 'Звук': 'Sound', 'Включён': 'On', 'Выключен': 'Off', 'Обучение': 'Tutorial', 'Пройти заново': 'Restart', 'Сброс игры': 'Reset game',
  'Удалит весь прогресс без возможности вернуть. Язык и звук сохранятся.': 'Deletes all progress permanently. Language and sound settings are kept.', 'Сбросить прогресс': 'Reset progress',
  'Нажмите ещё раз для подтверждения': 'Press again to confirm', 'Прогресс сброшен': 'Progress reset', 'Версия': 'Version', 'Пропустить': 'Skip',
  'Достижение: {n} (+2% к доходу)': 'Achievement: {n} (+2% income)', 'Новое звание: {r}! +{n}': 'New rank: {r}! +{n}', 'Открыто:': 'Unlocked:',
  'Крупный клиент!': 'Big client!', 'Сделка закрыта: +': 'Deal closed: +', 'Основное сохранение повреждено: восстановлено из резервной копии': 'Main save was damaged: restored from backup',
  'Часы устройства отстают от последней игры: офлайн-награда не начислена': 'Device clock is behind your last session: no offline reward given', 'Пока вас не было: +': 'While you were away: +',
  // этап 4: города
  'Сингапур': 'Singapore', 'Нью-Йорк': 'New York', 'Мировая сеть': 'Global Network', 'Открыть все города': 'Open all cities', 'Штаб на месте': 'HQ Established', 'Выбрать штаб-квартиру': 'Choose a headquarters',
  'Общепит': 'Food & dining', 'Торговля и услуги': 'Retail & services', 'Промышленность и транспорт': 'Industry & transport', 'Технологии': 'Technology', 'Финансы и недвижимость': 'Finance & real estate',
  'Сначала откройте филиал в этом городе': 'Open a branch in this city first', 'Штаб-квартира уже здесь': 'The headquarters is already here', 'Штаб-квартира: {n}': 'Headquarters: {n}',
  'Налог −{n}%': 'Tax −{n}%', 'Обслуживание −{n}%': 'Maintenance −{n}%', 'Зарплаты −{n}%': 'Salaries −{n}%', 'Кнопка «Работать» ×{n}': '"Work" button ×{n}', 'Доход всех бизнесов ×{n}': 'All business income ×{n}',
  'Каждый открытый город даёт ×1.25 к доходу всех бизнесов и ×1.5 бизнесам своей отрасли. Один из открытых городов можно сделать штаб-квартирой: это даёт особый эффект. Первый выбор бесплатный, перенос стоит денег. Города и штаб сохраняются после IPO.': 'Each open city gives ×1.25 income to all businesses and ×1.5 to businesses in its industry. One open city can be your headquarters for a special effect. The first choice is free; moving costs money. Cities and HQ are kept after IPO.',
  'Штаб-квартира:': 'Headquarters:', 'Здесь штаб-квартира': 'Headquarters is here', 'Сделать штаб-квартирой · бесплатно': 'Make HQ · free', 'Перенести штаб-квартиру сюда': 'Move HQ here',
  // карта и филиалы
  'Нажмите на город на карте. Открытый город даёт ×1.25 к доходу всех бизнесов и ×1.5 бизнесам своей отрасли; в нём можно открывать филиалы ваших бизнесов, а один из городов сделать штаб-квартирой. Города и штаб сохраняются после IPO, филиалы продаются при IPO.': 'Tap a city on the map. An open city gives ×1.25 income to all businesses and ×1.5 to its industry; you can open branches of your businesses there, and make one city your headquarters. Cities and HQ are kept after IPO, branches are sold at IPO.',
  'Карта городов': 'City map', 'Филиалы': 'Branches', 'Филиалов:': 'Branches:', 'Открыть город': 'Open city', 'Откройте город, чтобы строить в нём филиалы.': 'Open the city to build branches in it.',
  'Филиал не требует менеджера. Доход филиала {n}% от домашнего бизнеса, в городе своей отрасли ×{m}. Всего филиалов: {k}.': 'A branch needs no manager. A branch earns {n}% of the home business, ×{m} in a city of its industry. Branches in total: {k}.',
  'Сначала купите бизнесы на вкладке «Бизнесы»: филиалы открываются только для них.': 'First buy businesses in the Firms tab: branches are only available for them.',
  'Сначала купите этот бизнес дома': 'Buy this business at home first', 'Достигнут максимум филиалов этого бизнеса в городе': 'Maximum branches of this business in the city reached',
  'Сан-Паулу': 'São Paulo', 'Мумбаи': 'Mumbai', 'Сидней': 'Sydney',
  'Океанский флот': 'Ocean Fleet', 'Горнодобывающая корпорация': 'Mining Corporation', 'Инвестиционный фонд': 'Investment Fund', 'Спутниковая связь': 'Satellite Network', 'Биотех-лаборатория': 'Biotech Lab', 'Сеть мегаполисов': 'Megacity Network',
  'Термоядерная энергетика': 'Fusion Energy', 'Искусственный интеллект': 'Artificial Intelligence', 'Лунная колония': 'Moon Colony', 'Межзвёздная торговля': 'Interstellar Trade',
  'Повелитель рынков': 'Market Lord', 'Хозяин планеты': 'Master of the Planet', 'Властелин галактики': 'Lord of the Galaxy',
  'Мировая монополия': 'World Monopoly', 'Доход всех бизнесов ×4': 'All business income ×4', 'Квантовая бухгалтерия': 'Quantum Accounting', 'Доход всех бизнесов ×6': 'All business income ×6', 'Космический маркетинг': 'Cosmic Marketing', 'Доход всех бизнесов ×10': 'All business income ×10',
  'Нейроинтерфейс': 'Neural Interface', 'Сила кнопки «Работать» ×10': '"Work" button power ×10',
  'Квадриллионер': 'Quadrillionaire', 'Заработать 1 Qa': 'Earn 1 Qa', 'Квинтиллионер': 'Quintillionaire', 'Заработать 1 Qi': 'Earn 1 Qi', 'Секстиллионер': 'Sextillionaire', 'Заработать 1 Sx': 'Earn 1 Sx', 'Септиллионер': 'Septillionaire', 'Заработать 1 Sp': 'Earn 1 Sp',
  'Первый филиал': 'First Branch', 'Открыть филиал бизнеса в городе': 'Open a business branch in a city', 'Сеть филиалов': 'Branch Network', 'Открыть 50 филиалов': 'Open 50 branches',
  // новости
  'Новости': 'News', 'Слухи: {x}': 'Rumor: {x}',
  'Акции «{n}» выросли на {p}% за последние минуты': 'Shares of "{n}" rose {p}% in the last few minutes', 'Акции «{n}» подешевели на {p}% за последние минуты': 'Shares of "{n}" fell {p}% in the last few minutes',
  'До звания «{r}» осталось заработать {n}': '{n} left to earn until the rank "{r}"', 'Банк напоминает: долг растёт на 4% в час': 'The bank reminds you: debt grows 4% per hour',
  'Деньги лежат без дела: вклад в банке приносит 2% в час': 'Idle cash: a bank deposit pays 2% per hour', 'Эксперты советуют вложиться в недвижимость': 'Experts recommend investing in real estate',
  'Выберите штаб-квартиру: она даёт особый эффект': 'Choose a headquarters: it gives a special effect', 'Рынок спокоен, бизнес идёт своим чередом': 'The market is calm, business as usual',
  // события
  'в городе замечены налоговые инспекторы': 'tax inspectors have been spotted in town', 'аналитики ждут всплеск спроса': 'analysts expect a surge in demand', 'эксперты предупреждают о спаде': 'experts warn of a downturn',
  'инвесторы присматриваются к компаниям вашего уровня': 'investors are eyeing companies at your level',
  'Скидка поставщика': 'Supplier Discount', 'Поставщик предлагает большую партию со скидкой.': 'A supplier offers a large batch at a discount.', 'поставщики снижают цены на крупные партии': 'suppliers are cutting prices on bulk orders',
  'Купить запас (−3% капитала, доход ×1.5 на 4 мин)': 'Buy stock (−3% of capital, income ×1.5 for 4 min)', 'Запас закуплен: доход ×1.5 на 4 минуты': 'Stock bought: income ×1.5 for 4 minutes', 'Отказаться': 'Decline', 'Предложение отклонено': 'Offer declined',
  'Забастовка': 'Strike', 'Сотрудники требуют повышения зарплат.': 'Employees demand higher salaries.', 'профсоюзы готовят требования': 'unions are preparing demands',
  'Повысить зарплаты (−6% капитала)': 'Raise salaries (−6% of capital)', 'Зарплаты повышены, работа идёт': 'Salaries raised, work goes on', 'Переждать (доход ×0.75 на 3 мин)': 'Wait it out (income ×0.75 for 3 min)', 'Забастовка закончилась сама': 'The strike ended by itself',
  'Вирусный ролик': 'Viral Video', 'Ролик о вашей компании разошёлся по сети.': 'A video about your company is spreading online.', 'в соцсетях обсуждают компании вашей отрасли': 'social media is buzzing about companies in your industry',
  'Поддержать рекламой (−2% капитала, доход ×2 на 2 мин)': 'Back it with ads (−2% of capital, income ×2 for 2 min)', 'Волна интереса: доход ×2 на 2 минуты': 'Wave of interest: income ×2 for 2 minutes', 'Ничего не делать (доход ×1.2 на 2 мин)': 'Do nothing (income ×1.2 for 2 min)', 'Небольшой всплеск интереса': 'A small burst of interest',
  'Конкурент снижает цены': 'Competitor Cuts Prices', 'Соседний бизнес начал ценовую войну.': 'A neighboring business started a price war.', 'на рынке поговаривают о ценовой войне': 'the market talks of a price war',
  'Ответить скидками (доход ×0.85 на 4 мин)': 'Answer with discounts (income ×0.85 for 4 min)', 'Клиенты остались с вами': 'Customers stayed with you', 'Не реагировать (40% шанс потерять 12%)': 'Ignore it (40% chance to lose 12%)', 'Клиенты вернулись сами': 'Customers came back on their own', 'Часть клиентов ушла: −12% капитала': 'Some customers left: −12% of capital',
  'Грант на развитие': 'Development Grant', 'Город предлагает грант малому бизнесу.': 'The city offers a grant to small business.', 'мэрия готовит программу поддержки бизнеса': 'city hall is preparing a business support program',
  'Принять грант (+6 мин дохода сразу)': 'Accept the grant (+6 min of income now)', 'Грант получен': 'Grant received', 'Отказаться (доход ×1.1 на 5 мин)': 'Decline (income ×1.1 for 5 min)', 'Работаем без льгот': 'Working without perks',
  'Кибератака': 'Cyberattack', 'Хакеры атаковали вашу систему учёта.': 'Hackers attacked your accounting system.', 'эксперты сообщают о волне кибератак': 'experts report a wave of cyberattacks',
  'Заплатить за защиту (−5% капитала)': 'Pay for protection (−5% of capital)', 'Защита восстановлена': 'Protection restored', 'Рискнуть (50% шанс потерять 15%)': 'Take the risk (50% chance to lose 15%)', 'Атака отбита сама': 'The attack fizzled out', 'Данные потеряны: −15% капитала': 'Data lost: −15% of capital',
  'Звёздный клиент': 'Celebrity Guest', 'Известная персона заглянула в ваш бизнес.': 'A famous person stopped by your business.', 'говорят, в городе появилась знаменитость': 'word is a celebrity is in town',
  'Устроить приём (+5 мин дохода сразу)': 'Throw a reception (+5 min of income now)', 'Приём удался': 'The reception was a hit', 'Не афишировать (доход ×1.2 на 3 мин)': 'Keep it quiet (income ×1.2 for 3 min)', 'Слух разошёлся сам': 'The word spread on its own',
  'Праздничный сезон': 'Holiday Season', 'Начинается сезон распродаж.': 'The sales season is starting.', 'близится сезон распродаж': 'the sales season is approaching',
  'Вложиться в акции (−4% капитала, доход ×1.8 на 3 мин)': 'Invest in promotions (−4% of capital, income ×1.8 for 3 min)', 'Распродажа удалась: доход ×1.8 на 3 минуты': 'The sale was a success: income ×1.8 for 3 minutes', 'Работать как обычно (доход ×1.25 на 3 мин)': 'Business as usual (income ×1.25 for 3 min)', 'Спокойный сезон': 'A quiet season',
  'Городской фестиваль': 'City Festival', 'В вашем городе проходит большой фестиваль.': 'A big festival is taking place in your city.', 'в городах готовятся к фестивалю': 'cities are preparing for a festival',
  'Спонсировать (−4% капитала, доход ×2 на 3 мин)': 'Sponsor it (−4% of capital, income ×2 for 3 min)', 'Фестиваль принёс клиентов: доход ×2 на 3 минуты': 'The festival brought customers: income ×2 for 3 minutes', 'Участвовать скромно (доход ×1.3 на 3 мин)': 'Take part modestly (income ×1.3 for 3 min)', 'Скромное участие окупилось': 'Modest participation paid off',
  'Рост цен на недвижимость': 'Real Estate Rally', 'Цены на недвижимость в городе пошли вверх.': 'Property prices in the city are rising.', 'риелторы говорят о росте цен': 'realtors talk of rising prices',
  'Сдать площади дороже (+10 мин дохода сразу)': 'Rent out at higher prices (+10 min of income now)', 'Аренда пересмотрена': 'Rents revised', 'Оставить как есть (доход ×1.3 на 5 мин)': 'Leave as is (income ×1.3 for 5 min)', 'Арендаторы довольны': 'Tenants are happy',
  'Биржевая лихорадка': 'Market Fever', 'Инвесторы скупают акции, цены растут.': 'Investors are buying shares, prices are rising.', 'на бирже заметен интерес к акциям': 'there is growing interest in shares on the market',
  'Сделать громкое заявление (−3% капитала, акции +10%)': 'Make a bold statement (−3% of capital, shares +10%)', 'Акции подорожали на 10%': 'Shares rose 10%', 'Не вмешиваться (акции −8%, +2 мин дохода)': 'Stay out (shares −8%, +2 min of income)', 'Рынок остыл: акции подешевели на 8%': 'The market cooled: shares fell 8%',
  'Слухи о банках': 'Bank Rumors', 'Ходят слухи о проблемах в банковской системе.': 'Rumors of trouble in the banking system are going around.', 'на бирже обсуждают состояние банков': 'the market is discussing the state of the banks',
  'Успокоить рынок (акции +5%, −2% капитала)': 'Calm the market (shares +5%, −2% of capital)', 'Рынок успокоился: акции +5%': 'The market calmed down: shares +5%', 'Переждать (акции −12%)': 'Wait it out (shares −12%)', 'Акции просели на 12%': 'Shares dropped 12%',
  // биржа
  'ЕдаПлюс': 'FoodPlus', 'Торг-Маркет': 'Trade Market', 'СталеПром': 'SteelWorks', 'Капитал-Банк': 'Capital Bank', 'НейроТех': 'NeuroTech', 'Орбита': 'Orbit',
  'Первая сделка': 'First Trade', 'Купить акции': 'Buy shares', 'Биржевой волк': 'Wolf of the Market', 'Заработать на бирже 1 M за всё время': 'Earn 1 M from the stock market in total',
  'Неизвестная акция': 'Unknown stock', 'Биржа откроется со званием «{r}»': 'The market unlocks at rank "{r}"', 'Лимит портфеля достигнут': 'Portfolio limit reached', 'Куплено акций на: ': 'Shares bought: ', 'У вас нет этих акций': 'You do not own these shares', 'Продано акций на: ': 'Shares sold: ',
  'Биржа': 'Market', 'Цены меняются, пока игра открыта. Покупка дороже на 1%, продажа дешевле на 1%. Лимит портфеля зависит от дохода. Дивиденды идут сами. При IPO акции продаются вместе с компанией.': 'Prices move while the game is open. Buying costs 1% more, selling pays 1% less. The portfolio limit depends on your income. Dividends are paid automatically. Shares are sold with the company at IPO.',
  'Биржа откроется со званием «{r}» ({n} заработано).': 'The market unlocks at rank "{r}" ({n} earned).', 'Портфель:': 'Portfolio:', 'Дивиденды:': 'Dividends:', 'Ваш пакет:': 'Your stake:', 'Купить 25% лимита': 'Buy 25% of limit', 'Купить на всё': 'Buy max', 'Продать всё': 'Sell all',
  // недвижимость
  'Студия': 'Studio Flat', 'Склад': 'Warehouse', 'Офисное здание': 'Office Building', 'Торговый центр': 'Shopping Mall', 'Бизнес-центр': 'Business Center', 'Курортный отель': 'Resort Hotel', 'Небоскрёб': 'Skyscraper', 'Частный остров': 'Private Island',
  'Домовладелец': 'Landlord', 'Купить первую недвижимость': 'Buy your first property', 'Арендный магнат': 'Rental Tycoon', 'Купить 25 объектов недвижимости': 'Buy 25 properties',
  'Недвижимость откроется со званием «{r}»': 'Real estate unlocks at rank "{r}"', 'Достигнут максимум этого вида недвижимости': 'Maximum of this property type reached', 'Недвижимость': 'Real estate', 'аренда': 'rent', 'Максимум': 'Max',
  'Недвижимость откроется со званием «{r}» ({n} заработано).': 'Real estate unlocks at rank "{r}" ({n} earned).', 'Аренда недвижимости': 'Property rent',
  // банк
  'Банковский клиент': 'Bank Client', 'Положить деньги на вклад': 'Put money into a deposit', 'Чистая кредитная история': 'Clean Credit History', 'Взять кредит и полностью погасить его': 'Take a loan and repay it in full',
  'Лимит вклада достигнут': 'Deposit limit reached', 'На вклад внесено: +': 'Deposited: +', 'Вклад пуст': 'Deposit is empty', 'Со вклада снято: +': 'Withdrawn: +', 'Лимит кредита исчерпан': 'Loan limit reached',
  'Кредит получен: +': 'Loan received: +', 'Долгов нет': 'No debt', 'Долг погашен на: ': 'Debt repaid: ', 'Банк': 'Bank',
  'Вклад растёт на 2% в час и защищён от штрафов событий. Кредит даёт деньги сразу, но растёт на 4% в час, берёт комиссию 5% и пока он не погашен, доход ×0.9. Оба лимита зависят от вашего дохода. При IPO банк обнуляется.': 'A deposit grows 2% per hour and is safe from event fines. A loan gives money at once but grows 4% per hour, charges a 5% fee, and while it is unpaid income is ×0.9. Both limits depend on your income. The bank resets on IPO.',
  'Внести всё возможное': 'Deposit all you can', 'Снять вклад': 'Withdraw deposit', 'Взять кредит': 'Take a loan', 'Погасить долг': 'Repay debt', 'Вклад': 'Deposit', 'Долг': 'Debt', 'Лимит кредита': 'Loan limit',
  // обучение
  'Нажимайте «Работать», чтобы заработать первые деньги.': 'Press "Work" to earn your first money.',
  'Накопите 15 и купите «Ларёк с кофе» на вкладке «Бизнесы».': 'Save up 15 and buy a "Coffee Stand" in the Firms tab.',
  'Наймите менеджера: без него бизнес даёт только половину дохода.': 'Hire a manager: without one a business earns only half its income.',
  'Откройте вкладку «Финансы»: там видно, куда уходят зарплаты, обслуживание и налог.': 'Open the Finance tab: it shows where salaries, maintenance and tax go.',
  'Во вкладке «Развитие» можно умножить доход и снизить налог.': 'In the Upgrades tab you can multiply income and lower taxes.',
  'Во вкладке «Цели» ждут награда дня, звания и задания. Удачи!': 'The Goals tab has your daily reward, ranks and tasks. Good luck!',
  'Алмазы': 'Diamonds',
  'Вторая валюта. Бесплатно: достижения +{a}, звания +{r}, недельные задания +{w}, седьмой день серии +{s}, ролики рекламы. Лутбоксов и случайных наград нет: цена и результат всегда видны заранее.': 'The second currency. Free sources: achievements +{a}, ranks +{r}, weekly tasks +{w}, day 7 of a streak +{s}, rewarded ads. No loot boxes or random rewards: price and result are always shown up front.',
  'Тестовый режим.': 'Test mode.',
  'Доход ×2 на 30 минут за просмотр ролика.': 'Income ×2 for 30 minutes for watching an ad.',
  'Покупка алмазов появится позже. Все алмазы пока можно получить бесплатно.': 'Diamond purchases will come later. For now all diamonds can be earned for free.',
  'Платежи и реклама имитируются: деньги не списываются. Реальная оплата будет подключена только с вашего разрешения.': 'Payments and ads are simulated: no money is charged. Real payments will be enabled only with your permission.',
  'тест': 'test',
  'Реклама за алмазы': 'Ad for diamonds',
  'Получить {n} алмаза за ролик. Не больше {m} в день.': 'Get {n} diamonds per video. At most {m} per day.',
  'На сегодня ролики за алмазы закончились': 'No more diamond videos today',
  'Реклама недоступна': 'Ad unavailable',
  'За алмазы': 'For diamonds',
  'Пакеты алмазов (тест)': 'Diamond packs (test)',
  '{n} алмазов': '{n} diamonds',
  'Тестовая покупка: деньги не списываются': 'Test purchase: no money is charged',
  'Тестовая покупка': 'Test purchase',
  '{n} алмазов за {p}. Это тест: деньги не списываются, оплата не подключена.': '{n} diamonds for {p}. This is a test: no money is charged, payment is not connected.',
  'Подтвердить (тест)': 'Confirm (test)',
  'Отмена': 'Cancel',
  'Платёж не подтверждён': 'Payment not confirmed',
  'Сегодня осталось роликов: {n}': 'Videos left today: {n}',
  'Удалит весь прогресс без возможности вернуть. Язык, звук, алмазы и всё купленное сохранятся.': 'Deletes all progress permanently. Language, sound, diamonds and everything purchased are kept.',
  'Достижение: {n} (+2% к доходу, +{d} алм.)': 'Achievement: {n} (+2% income, +{d} diamonds)',
  'Новое звание: {r}! +{n} и +{d} алм.': 'New rank: {r}! +{n} and +{d} diamonds',
  'Не хватает алмазов': 'Not enough diamonds',
  'Деловой подъём на 1 час активирован': 'Business Boom for 1 hour activated',
  'Доход за 30 минут получен': '30 minutes of income received',
  'Офлайн-лимит увеличен на 4 часа': 'Offline limit extended by 4 hours',
  'Эта покупка уже зачислена': 'This purchase was already credited',
  'Зачислено алмазов: {n}': 'Diamonds credited: {n}',
  'Получено алмазов: {n}': 'Diamonds received: {n}',
  'Резервная копия': 'Backup',
  'Код сохранения можно скопировать и хранить у себя. Загрузка кода заменит текущий прогресс.': 'You can copy the save code and keep it. Loading a code replaces your current progress.',
  'Код сохранения': 'Save code',
  'Показать код': 'Show code',
  'Загрузить из кода': 'Load from code',
  'Код показан и скопирован': 'Code shown and copied',
  'Код не подходит или повреждён': 'The code is invalid or damaged',
  'Прогресс загружен': 'Progress loaded',
  'Облачное сохранение': 'Cloud save',
  'Почта': 'Email',
  'Пароль (от 8 знаков)': 'Password (8+ characters)',
  'Войти': 'Sign in',
  'Создать аккаунт': 'Create account',
  'Войдите, чтобы прогресс хранился в облаке и был доступен на другом устройстве. Облако не заменяет прогресс молча: при расхождении вы выбираете сами.': 'Sign in to keep your progress in the cloud and use it on another device. The cloud never silently replaces your progress: if they differ, you choose.',
  'Сохранить в облако': 'Save to cloud',
  'Загрузить из облака': 'Load from cloud',
  'Выйти': 'Sign out',
  'Прогресс загружен из облака': 'Progress loaded from the cloud',
  'Сохранено в облаке': 'Saved to the cloud',
  'Облачное сохранение повреждено': 'The cloud save is damaged',
  'Какой прогресс оставить?': 'Which progress do you want to keep?',
  'В облаке': 'In the cloud',
  'На этом устройстве': 'On this device',
  'Взять из облака': 'Use the cloud save',
  'Оставить здесь (заменит облако)': 'Keep this one (replaces the cloud)',
  'Решить позже': 'Decide later',
  'Нет связи с облаком': 'Cannot reach the cloud',
  'Не удалось войти: проверьте почту и пароль': 'Sign-in failed: check your email and password',
  'Пароль должен быть не короче 8 знаков': 'Password must be at least 8 characters',
  'Не удалось создать аккаунт: {e}': 'Could not create the account: {e}',
  'Аккаунт создан. Подтвердите почту по письму и войдите.': 'Account created. Confirm your email from the message, then sign in.',
  'Аккаунт': 'Account',
  'Автосохранение на паузе: выберите прогресс кнопкой «Загрузить из облака».': 'Autosave is paused: choose a progress with the "Load from cloud" button.',
  'Нужно войти заново': 'Please sign in again',
  'В облаке более новое сохранение': 'The cloud has a newer save',
  'Сохранение слишком большое': 'The save is too large',
  'Облако ответило с ошибкой': 'The cloud returned an error',
  'Облако недоступно': 'The cloud is unavailable',
  'Подождите…': 'Please wait…',
  'Облако через ваш аккаунт Claude: войти не нужно.': 'Cloud via your Claude account: no sign-in needed.',
  'Родной город': 'Home city',
  'Вернуться в родной город': 'Back to home city',
  'К бизнесам': 'To businesses',
  'Здесь началась ваша империя: главные бизнесы работают отсюда. Города на карте добавляют к ним множитель дохода и филиалы.': 'Your empire began here: your main businesses run from this city. The cities on the map add an income multiplier and branches to them.',
  'Открыто бизнесов: {n} · открыто городов: {k}': 'Businesses owned: {n} · cities opened: {k}',
  'Кликер-легенда': 'Clicker Legend',
  'Нажать «Работать» 5000 раз': 'Tap "Work" 5000 times',
  'Крупный игрок': 'Big Player',
  'Купить 300 бизнесов всего': 'Buy 300 businesses in total',
  'Мастер сделок': 'Deal Master',
  'Провести 50 сделок на бирже': 'Make 50 stock trades',
  'Биржевая акула': 'Market Shark',
  'Заработать на бирже 1 B за всё время': 'Earn 1 B on the stock market in total',
  'Кризис-менеджер': 'Crisis Manager',
  'Решить 25 событий': 'Resolve 25 events',
  'Серийный предприниматель': 'Serial Entrepreneur',
  'Провести 5 IPO': 'Do 5 IPOs',
  'Глобальная сеть филиалов': 'Global Branch Network',
  'Открыть 200 филиалов': 'Open 200 branches',
  'Король недвижимости': 'Real Estate King',
  'Купить 100 объектов недвижимости': 'Buy 100 properties',
  'Кадровик': 'HR Pro',
  'Нанять сотрудников и менеджеров 100 раз': 'Hire staff and managers 100 times',
  'Вклад в будущее': 'Investing in the Future',
  'Сделать 10 вкладов в банке': 'Make 10 bank deposits',
  'Патент на изобретение': 'Patent on an Invention',
  'Ваши инженеры подали заявку на патент.': 'Your engineers have filed a patent application.',
  'в отрасли идёт гонка патентов': 'a patent race is on in the industry',
  'Оформить патент (−3% капитала, доход ×1.6 на 5 мин)': 'File the patent (−3% of capital, income ×1.6 for 5 min)',
  'Патент получен: доход ×1.6 на 5 минут': 'Patent granted: income ×1.6 for 5 minutes',
  'Продать права (+5 мин дохода сразу)': 'Sell the rights (+5 min of income at once)',
  'Права проданы': 'Rights sold',
  'Ураган': 'Hurricane',
  'Непогода нарушила работу города.': 'Bad weather has disrupted the city.',
  'синоптики предупреждают о буре': 'forecasters warn of a storm',
  'Оплатить ремонт (−4% капитала)': 'Pay for repairs (−4% of capital)',
  'Всё починено': 'Everything is repaired',
  'Подождать (доход ×0.8 на 3 мин)': 'Wait it out (income ×0.8 for 3 min)',
  'Непогода прошла': 'The storm has passed',
  'Деловая выставка': 'Trade Show',
  'Вас приглашают на крупную отраслевую выставку.': 'You are invited to a major industry trade show.',
  'готовится отраслевая выставка': 'an industry trade show is being prepared',
  'Показать стенд (−3% капитала, доход ×1.7 на 4 мин)': 'Set up a stand (−3% of capital, income ×1.7 for 4 min)',
  'Контракты подписаны: доход ×1.7 на 4 минуты': 'Contracts signed: income ×1.7 for 4 minutes',
  'Отправить менеджера (доход ×1.2 на 4 мин)': 'Send a manager (income ×1.2 for 4 min)',
  'Пара новых контактов': 'A few new contacts',
  'Скандал в прессе': 'Press Scandal',
  'Журналисты пишут о проблемах в вашей отрасли.': 'Journalists are writing about problems in your industry.',
  'в прессе растёт критика отрасли': 'criticism of the industry is growing in the press',
  'Выступить с заявлением (−2% капитала)': 'Issue a statement (−2% of capital)',
  'Репутация сохранена': 'Reputation saved',
  'Промолчать (35% шанс потерять 10%)': 'Stay silent (35% chance to lose 10%)',
  'Шум утих сам': 'The noise died down by itself',
  'Репутация пострадала: −10% капитала': 'Reputation damaged: −10% of capital',
  'Слияние с партнёром': 'Merger with a Partner',
  'Партнёр предлагает объединить усилия.': 'A partner offers to join forces.',
  'партнёры обсуждают слияния': 'partners are discussing mergers',
  'Объединиться (+8 мин дохода сразу)': 'Merge (+8 min of income at once)',
  'Слияние прошло успешно': 'The merger went well',
  'Остаться независимыми (доход ×1.15 на 6 мин)': 'Stay independent (income ×1.15 for 6 min)',
  'Независимость сохранена': 'Independence kept',
  'Туристический сезон': 'Tourist Season',
  'В ваши города приехало много туристов.': 'Many tourists have come to your cities.',
  'туристические агентства ждут наплыва гостей': 'travel agencies expect a flood of guests',
  'Открыть сезонные точки (−3% капитала, доход ×2 на 4 мин)': 'Open seasonal outlets (−3% of capital, income ×2 for 4 min)',
  'Туристы довольны: доход ×2 на 4 минуты': 'Tourists are happy: income ×2 for 4 minutes',
  'Работать как обычно (доход ×1.3 на 4 мин)': 'Carry on as usual (income ×1.3 for 4 min)',
  'Приятный сезон': 'A pleasant season',
  'Для покупки войдите в аккаунт: Настройки → Облачное сохранение': 'To buy, sign in first: Settings → Cloud save',
  'Оплата прошла, но сервер пока не подтвердил. Деньги не пропадут: проверка повторится при следующем открытии.': 'Payment went through but the server has not confirmed it yet. Nothing is lost: the check will be retried the next time you open the game.',
  // премиум-бизнесы
  'Люксовый автосалон': 'Luxury Car Dealership', 'Сеть премиум-отелей': 'Premium Hotel Chain', 'Международный логистический центр': 'International Logistics Center', 'Деловой квартал Velnox': 'Velnox Business District',
  'Премиум-бизнесы': 'Premium Businesses',
  'Дорогие объекты за обычный капитал: без алмазов, рекламы и реальных платежей. Их доход не зависит от общих множителей и рекламы, он растёт от расширений и от открытых городов своей отрасли (×{m} за город). При IPO они продаются вместе с компанией.': 'Expensive assets bought with regular capital: no diamonds, ads or real payments. Their income does not depend on global multipliers or ads; it grows from expansions and from open cities of their industry (×{m} per city). In an IPO they are sold together with the company.',
  'звание «{r}»': 'rank "{r}"', 'открытых городов: {n}': 'open cities: {n}', 'Условие открытия: {c}': 'Unlock condition: {c}', 'нет': 'none',
  'звание «{r}» (сейчас «{c}»)': 'rank "{r}" (now "{c}")', 'ещё городов: {n} (открыто {k} из {m})': 'cities still needed: {n} ({k} of {m} open)', 'Не хватает: {x}': 'Missing: {x}',
  'Откроется чистая прибыль: {i}/сек': 'Net profit once bought: {i}/sec', 'Окупаемость: около {h} ч начисляемого дохода': 'Payback: about {h} h of accrued income',
  'Чистая прибыль: {i}/сек · уровень {l} из {m}': 'Net profit: {i}/sec · level {l} of {m}', 'Все расширения куплены': 'All expansions bought', 'Расширение {n} из {k}: прибыль +{d}/сек': 'Expansion {n} of {k}: profit +{d}/sec',
  'Расширить': 'Expand',
  'в том числе премиум-бизнесы (после расходов и налога)': 'of which premium businesses (after costs and tax)',
  'Отмена': 'Cancel', 'Подтвердить IPO': 'Confirm IPO',
  'В продажу входят: бизнесы и персонал, недвижимость, филиалы, акции, вклад и долг, а также премиум-бизнесы и все их расширения (сейчас объектов: {n}, расширений: {k}). Открытые города сохраняются.': 'Sold in the IPO: businesses and staff, property, branches, stocks, deposit and debt, as well as premium businesses and all their expansions (now: {n} assets, {k} expansions). Opened cities are kept.',
  'Нужно звание «{r}»': 'Rank "{r}" required', 'Нужно открыть ещё городов: {n}': 'Cities still to open: {n}', 'Куплено: {n}': 'Bought: {n}', 'Расширение куплено: {n}': 'Expansion bought: {n}',
  'Аренда не облагается налогом и растёт вместе с общим множителем дохода, но медленнее него (в степени 0.4). Недвижимость продаётся при IPO вместе с компанией.': 'Rent is tax-free and grows with the total income multiplier, but more slowly (to the power of 0.4). Property is sold in an IPO together with the company.',
};

export const EN = Object.assign({}, EN_BASE, EN_NEW);
