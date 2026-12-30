// Игровые действия. Все функции меняют переданное состояние S и возвращают { ok, msg }.
// Время: tn — доверенное время = max(системное, самое позднее виденное). Перевод часов назад ничего не даёт.
import * as C from './config.js';
import * as E from './economy.js';
import { fresh } from './state.js';
import * as T from './tasks.js';
import * as M from './market.js';
import * as NL from './north.js';

const ok = (msg, vars) => ({ ok: true, msg, vars });
const no = (msg, vars) => ({ ok: false, msg, vars });

export function trustedNow(S, now) {
  const tn = Math.max(now, S.maxSeen || 0);
  S.maxSeen = tn;
  return tn;
}
export function dateKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

export function addCash(S, x) {
  if (!Number.isFinite(x) || x <= 0) return;
  S.cash = Math.min(C.MAX_NUM, S.cash + x);
  S.run = Math.min(C.MAX_NUM, S.run + x);
  S.total = Math.min(C.MAX_NUM, S.total + x);
}
export function spend(S, cost) {
  if (!Number.isFinite(cost) || cost < 0 || S.cash < cost) return false;
  S.cash -= cost;
  if (S.cash < 0) S.cash = 0;
  return true;
}

// dt — секунды активной игры (из монотонных часов), не больше 5 за вызов
export function tick(S, dt, tn, autoState) {
  dt = Math.max(0, Math.min(dt, 5));
  bankAccrue(S, tn);
  M.tickMarket(S, dt);
  addCash(S, M.dividendPerSec(S) * dt);
  const income = E.ips(S, tn);
  addCash(S, income * dt);
  if (S.auto) {
    autoState.acc += dt;
    while (autoState.acc >= 0.5) { autoState.acc -= 0.5; addCash(S, E.clickValue(S, tn)); }
  }
  S.rival = Math.min(C.MAX_NUM, S.rival + Math.max(income * 0.8, 2) * dt * (S.rival > S.run * 3 ? 0.2 : 1));
}
export function work(S, tn) {
  const v = E.clickValue(S, tn);
  addCash(S, v);
  S.clicks++;
  if (S.north) NL.count(S, tn, 'click');
  return v;
}

export function buyVenture(S, id, n) {
  const v = C.VENTURES.find((x) => x.id === id);
  if (!v || !(n >= 1)) return no('Нечего покупать');
  if (!spend(S, E.venturePrice(S, v, n))) return no('Не хватает денег');
  S.owned[id] = (S.owned[id] || 0) + n;
  S.stats.bought += n;
  if (S.north) NL.count(S, trustedNow(S, Date.now()), 'deal');
  return ok();
}
export function hireManager(S, id) {
  const v = C.VENTURES.find((x) => x.id === id);
  if (!v || S.mgr[id] || !(S.owned[id] > 0)) return no('Менеджер недоступен');
  if (!spend(S, E.managerPrice(v))) return no('Не хватает денег');
  S.mgr[id] = 1; S.stats.hired++;
  if (S.north) NL.count(S, trustedNow(S, Date.now()), 'deal');
  return ok('Менеджер нанят: {n}', { n: v.n });
}
export function hireStaff(S, id) {
  const v = C.VENTURES.find((x) => x.id === id);
  const l = S.staff[id] || 0;
  if (!v || l >= C.STAFF_MAX || !(S.owned[id] > 0)) return no('Персонал недоступен');
  if (!spend(S, E.staffPrice(S, v))) return no('Не хватает денег');
  S.staff[id] = l + 1; S.stats.hired++;
  if (S.north) NL.count(S, trustedNow(S, Date.now()), 'deal');
  return ok();
}
export function buyUpgrade(S, id) {
  const u = C.UPGRADES.find((x) => x.id === id);
  if (!u || S.ups[id]) return no('Уже куплено');
  if (!spend(S, u.cost)) return no('Не хватает денег');
  S.ups[id] = 1;
  return ok();
}
// Штаб-квартира: первая бесплатна, перенос стоит денег. Эффект зависит от города (см. CITIES).
export function setHq(S, id, tn) {
  const c = C.CITIES.find((x) => x.id === id);
  if (!c || !S.cities[id]) return no('Сначала откройте филиал в этом городе');
  if (S.hq === id) return no('Штаб-квартира уже здесь');
  if (S.hq && !spend(S, E.hqCost(S, tn))) return no('Не хватает денег');
  S.hq = id;
  return ok('Штаб-квартира: {n}', { n: c.n });
}
export function buyProperty(S, id, n = 1) {
  const p = C.PROPERTIES.find((x) => x.id === id);
  if (!p || !(n >= 1)) return no('Нечего покупать');
  if (!E.propUnlocked(S)) return no('Недвижимость откроется со званием «{r}»', { r: C.RANKS[C.PROP_RANK].n });
  const have = S.prop[id] || 0;
  if (have + n > C.PROP_MAX) return no('Достигнут максимум этого вида недвижимости');
  if (!spend(S, E.propPrice(S, p, n))) return no('Не хватает денег');
  S.prop[id] = have + n; S.stats.props += n;
  return ok();
}
export function buyBranch(S, cityId, vid, n = 1) {
  const c = C.CITIES.find((x) => x.id === cityId), v = C.VENTURES.find((x) => x.id === vid);
  if (!c || !v || !(n >= 1)) return no('Нечего покупать');
  if (!S.cities[cityId]) return no('Сначала откройте филиал в этом городе');
  if (!E.branchAvailable(S, v)) return no('Сначала купите этот бизнес дома');
  const have = E.branchCount(S, cityId, vid);
  if (have + n > C.BRANCH_MAX) return no('Достигнут максимум филиалов этого бизнеса в городе');
  if (!spend(S, E.branchPrice(S, cityId, v, n))) return no('Не хватает денег');
  if (!S.br[cityId]) S.br[cityId] = {};
  S.br[cityId][vid] = have + n; S.stats.branches += n;
  return ok();
}
// Премиум-бизнес: первая покупка и три расширения за обычный капитал. expect — уровень, который игрок видел на карточке:
// если он уже изменился (повторное нажатие), покупка не повторяется.
export function buyPremium(S, id, expect) {
  const p = C.PREMIUM.find((x) => x.id === id);
  if (!p) return no('Нечего покупать');
  const lv = E.premiumLevel(S, id);
  if (expect !== undefined && expect !== lv) return no('Уже куплено');
  if (lv >= E.premiumMax()) return no('Все расширения куплены');
  if (lv === 0) {
    const m = E.premiumMissing(S, p);
    if (m.rank) return no('Нужно звание «{r}»', { r: C.RANKS[m.rank].n });
    if (m.cities) return no('Нужно открыть ещё городов: {n}', { n: m.cities });
  }
  if (!spend(S, E.premiumNextPrice(S, p))) return no('Не хватает денег');
  S.pre[id] = lv + 1;
  if (lv === 0) return ok('Куплено: {n}', { n: p.n });
  return ok('Расширение куплено: {n}', { n: p.n });
}
export function buyCity(S, id) {
  const c = C.CITIES.find((x) => x.id === id);
  if (!c || S.cities[id]) return no('Уже открыт');
  if (!spend(S, c.cost)) return no('Не хватает денег');
  S.cities[id] = 1;
  return ok('Открыт филиал: {n}', { n: c.n });
}

export function ipo(S) {
  const g = E.ipoGain(S);
  if (g < 1) return no('Нужно заработать 1 M');
  S.inv += g; S.ipos++; S.bank.dep = 0; S.bank.debt = 0; S.prop = {}; S.br = {}; S.pre = {}; for (const k of Object.keys(S.sh)) { S.sh[k] = 0; S.basis[k] = 0; }
  S.cash = 0; S.run = 0; S.owned = {}; S.mgr = {}; S.staff = {}; S.ups = {};
  return ok('IPO! Получено инвесторов: {n}', { n: g });
}
export function acquireRival(S) {
  const cost = S.rival;
  if (!spend(S, cost)) return no('Не хватает денег');
  S.acq++;
  S.rival = Math.min(C.MAX_NUM, Math.max(cost * 20, 5e4));
  return ok('Омега поглощена! Доход ×1.3 навсегда');
}

// Ежедневная награда: другая календарная дата И прошло не меньше 18 часов по доверенному времени.
export function canClaimDaily(S, tn) {
  return S.lastDaily !== dateKey(tn) && tn - S.lastDailyTs >= C.DAILY_MIN_GAP_MS;
}
export function claimDaily(S, tn) {
  if (!canClaimDaily(S, tn)) return no('Награда уже получена');
  const y = dateKey(tn - 864e5);
  S.streak = S.lastDaily === y ? Math.min(S.streak + 1, 7) : 1;
  const amount = E.dailyAmount(S, tn, S.streak);
  S.lastDaily = dateKey(tn); S.lastDailyTs = tn;
  addCash(S, amount); if (S.streak === 7) addDia(S, C.DIA_STREAK7);
  return { ok: true, amount, msg: 'Награда: +' };
}

// События рынка
export function setMarket(S, m, sec, tn) { S.mktMult = m; S.mktUntil = tn + sec * 1000; }
export function applyEvent(S, opt, tn, rnd = Math.random) {
  const fx = opt.fx; let msg = opt.msg; S.stats.events++;
  if (fx.cashPct) S.cash = Math.max(0, S.cash * (1 + fx.cashPct));
  if (fx.chance && rnd() < fx.chance.p) { S.cash = Math.max(0, S.cash * (1 + fx.chance.cashPct)); msg = opt.msgBad || msg; }
  if (fx.stockPct) M.shiftPrices(S, fx.stockPct);
  if (fx.gainSec) addCash(S, Math.max(100, E.ips(S, tn) * fx.gainSec));
  if (fx.mkt) setMarket(S, fx.mkt[0], fx.mkt[1], tn);
  return ok(msg);
}

// Достижения
function achDone(S, c) {
  switch (c.type) {
    case 'total': return S.total >= c.v;
    case 'clicks': return S.clicks >= c.v;
    case 'owned': return E.totalOwned(S) >= c.v;
    case 'allVentures': return C.VENTURES.every((v) => (S.owned[v.id] || 0) > 0);
    case 'staffMax': return C.VENTURES.some((v) => (S.staff[v.id] || 0) >= C.STAFF_MAX);
    case 'cities': return E.cityCount(S) >= c.v;
    case 'ipos': return S.ipos >= c.v;
    case 'acq': return S.acq >= c.v;
    case 'hq': return !!S.hq;
    case 'stat': return (S.stats[c.k] || 0) >= c.v;
    default: return false;
  }
}
export function checkAchievements(S) {
  const got = [];
  for (const a of C.ACHIEVEMENTS) if (!S.ach[a.id] && achDone(S, a.c)) { S.ach[a.id] = 1; addDia(S, C.DIA_ACH); got.push(a); }
  return got;
}

// Офлайн-доход. Если часы отмотаны назад, награды нет.
export function offlineAway(S, now) {
  if (now < (S.maxSeen || 0) - 120000) return { sec: 0, rollback: true };
  const sec = Math.max(0, Math.min((now - S.t) / 1000, E.offlineCap(S)));
  return { sec, rollback: false };
}
export function applyOffline(S, now) {
  const { sec, rollback } = offlineAway(S, now);
  const tn = trustedNow(S, now);
  const income = E.ips(S, tn);
  if (sec < 60 || income <= 0) return { amount: 0, rollback };
  const amount = income * sec * C.OFFLINE_RATE;
  addCash(S, amount);
  return { amount, rollback };
}

// Магазин. Пока PAYMENTS_LIVE=false выдаёт товары бесплатно (демо).
// Алмазы. Копить можно до MAX_NUM, тратить только целое число.
export function addDia(S, n) { if (Number.isFinite(n) && n > 0) S.dia = Math.min(C.MAX_NUM, S.dia + Math.floor(n)); }
export function spendDia(S, n) { if (!Number.isFinite(n) || n < 0 || S.dia < n) return false; S.dia -= n; return true; }
export function buyWithDiamonds(S, id, tn) {
  const it = C.DIA_ITEMS.find((x) => x.id === id);
  if (!it) return no('Неизвестный товар');
  if (it.once && ((it.kind === 'offline' && S.offX) || (it.kind === 'shop' && ((id === 'auto' && S.auto) || (id === 'perm' && S.perm))))) return no('Уже куплено');
  if (!spendDia(S, it.cost)) return no('Не хватает алмазов');
  if (it.kind === 'boost') { S.boost = Math.max(S.boost, tn) + 3600e3; return ok('Деловой подъём на 1 час активирован'); }
  if (it.kind === 'cash') { addCash(S, Math.max(100, E.ips(S, tn) * 1800)); return ok('Доход за 30 минут получен'); }
  if (it.kind === 'offline') { S.offX = true; return ok('Офлайн-лимит увеличен на 4 часа'); }
  return grantShop(S, id, tn);
}
export function buySkinWithDiamonds(S, id) {
  const sk = C.SKINS.find((x) => x.id === id);
  if (!sk) return no('Неизвестный скин');
  if (S.skins[id]) { S.skin = id; return ok('Скин применён'); }
  if (!spendDia(S, sk.dia)) return no('Не хватает алмазов');
  return grantSkin(S, id);
}
// Пакеты алмазов. Начисление идёт только по подтверждённой квитанции (receipt), одна квитанция — один раз.
// Сейчас квитанции тестовые (src/billing.js); при реальных платежах их будет выдавать сервер после проверки в Google Play.
export function grantPack(S, packId, receipt) {
  const p = C.PACKS.find((x) => x.id === packId);
  if (!p) return no('Неизвестный товар');
  if (typeof receipt !== 'string' || receipt.length < 8 || receipt.length > 80) return no('Платёж не подтверждён');
  if (S.rcpt.includes(receipt)) return no('Эта покупка уже зачислена');
  S.rcpt.push(receipt); if (S.rcpt.length > C.MAX_RECEIPTS) S.rcpt.splice(0, S.rcpt.length - C.MAX_RECEIPTS);
  addDia(S, p.dia);
  return ok('Зачислено алмазов: {n}', { n: p.dia });
}
// Реклама за алмазы: не больше DIA_AD_PER_DAY в день, пауза общая с рекламой за доход
export function finishAdDiamonds(S, tn) {
  if (S.adCool > tn) return no('Реклама ещё недоступна');
  const key = dateKey(tn); if (S.adDay.key !== key) S.adDay = { key, n: 0 };
  if (S.adDay.n >= C.DIA_AD_PER_DAY) return no('На сегодня ролики за алмазы закончились');
  S.adDay.n++; S.adCool = tn + C.AD_COOLDOWN_MS; addDia(S, C.DIA_AD);
  return ok('Получено алмазов: {n}', { n: C.DIA_AD });
}
export function grantShop(S, id, tn) {
  if (id === 'boost') { S.boost = Math.max(S.boost, tn) + C.BOOST_MS; return ok('Деловой подъём активирован'); }
  if (id === 'perm') { S.perm = true; return ok('VIP-статус активирован'); }
  if (id === 'auto') { S.auto = true; return ok('Автоменеджер нанят'); }
  if (id === 'pass') { S.pass = Math.max(S.pass, tn) + C.PASS_MS; return ok('Бизнес-пропуск активирован на 30 дней'); }
  return no('Неизвестный товар');
}
export function grantSkin(S, id) {
  if (!C.SKINS.some((s) => s.id === id)) return no('Неизвестный скин');
  S.skins[id] = 1; S.skin = id;
  return ok('Скин применён');
}
export function finishAd(S, tn) {
  if (S.adCool > tn) return no('Реклама ещё недоступна');
  S.adUntil = Math.max(S.adUntil, tn) + C.AD_MS;
  S.adCool = tn + C.AD_COOLDOWN_MS;
  return ok('Награда получена: доход ×2 на 30 минут');
}
// Сброс прогресса: язык, звук и состояние обучения — настройки, а не прогресс, поэтому сохраняются.
export function buyStock(S, id, amount, tn) { return M.buyStock(S, id, amount, tn); }
export function sellStock(S, id, fraction) { return M.sellStock(S, id, fraction); }
// Купленное за реальные деньги и настройки не сбрасываются: алмазы, VIP, автоменеджер, пропуск, скины, квитанции.
export function resetAll(now, old) {
  const S = fresh(now);
  if (old) { for (const k of ['lang', 'sound', 'calm', 'tut', 'dia', 'offX', 'rcpt', 'perm', 'auto', 'pass', 'skins', 'skin', 'north', 'coll', 'route']) S[k] = old[k]; }
  return S;
}

// Банк. Проценты начисляются по доверенному времени, максимум за BANK_MAX_HOURS за один раз.
export function bankAccrue(S, tn) {
  const b = S.bank;
  if (!(tn > b.t)) return;
  const h = Math.min((tn - b.t) / 3600e3, C.BANK_MAX_HOURS); b.t = tn;
  if (b.dep > 0) b.dep = Math.min(C.MAX_NUM, b.dep * (1 + C.DEP_RATE * h));
  if (b.debt > 0) b.debt = Math.min(C.MAX_NUM, b.debt * (1 + C.LOAN_RATE * h));
}
export function bankDeposit(S, amount, tn) {
  bankAccrue(S, tn);
  const room = Math.max(0, E.depositCap(S, tn) - S.bank.dep);
  const a = Math.min(amount === 'all' ? S.cash : amount, S.cash, room);
  if (!(a > 0)) return no(room <= 0 ? 'Лимит вклада достигнут' : 'Не хватает денег');
  S.cash -= a; S.bank.dep += a; S.stats.deposits++;
  return { ok: true, amount: a, msg: 'На вклад внесено: +' };
}
export function bankWithdraw(S, tn) {
  bankAccrue(S, tn);
  const a = S.bank.dep; if (!(a > 0)) return no('Вклад пуст');
  S.bank.dep = 0; S.cash = Math.min(C.MAX_NUM, S.cash + a); // деньги уже были заработаны: в «заработано» не добавляем
  return { ok: true, amount: a, msg: 'Со вклада снято: +' };
}
export function bankBorrow(S, tn) {
  bankAccrue(S, tn);
  const room = E.loanCap(S, tn) - S.bank.debt / (1 + C.LOAN_FEE);
  if (!(room > 1)) return no('Лимит кредита исчерпан');
  S.bank.debt += room * (1 + C.LOAN_FEE); S.cash = Math.min(C.MAX_NUM, S.cash + room);
  return { ok: true, amount: room, msg: 'Кредит получен: +' };
}
export function bankRepay(S, tn) {
  bankAccrue(S, tn);
  if (!(S.bank.debt > 0)) return no('Долгов нет');
  const a = Math.min(S.cash, S.bank.debt); if (!(a > 0)) return no('Не хватает денег');
  S.cash -= a; S.bank.debt -= a;
  if (S.bank.debt < 0.01) { S.bank.debt = 0; S.stats.repaid++; }
  return { ok: true, amount: a, msg: 'Долг погашен на: ' };
}

// Крупный клиент (случайная кнопка на экране)
export function crowdBonus(S, tn) {
  const amount = Math.max(50, E.ips(S, tn) * 90);
  addCash(S, amount); S.stats.crowd++;
  return amount;
}

// Ранги: проверка вызывается после изменения заработанного. Награда выдаётся один раз за ранг.
export function checkRank(S, tn) {
  const idx = E.rankIndex(S), got = [];
  while (S.rankIdx < idx) {
    S.rankIdx++; addDia(S, C.DIA_RANK);
    const reward = E.rankReward(S, tn);
    addCash(S, reward);
    got.push({ rank: C.RANKS[S.rankIdx], reward });
  }
  return got;
}

// Задания
export function taskProgress(S, task) { return T.progress(S, task); }
export function taskRewardOf(S, kind, tn) { return T.taskReward(S, kind, tn); }
export function refreshTasks(S, tn) { return T.ensureTasks(S, tn); }
export function claimTask(S, kind, index, tn) {
  const list = S[kind].list, task = list[index];
  if (!task || task.claimed) return no('Задание уже получено');
  const p = T.progress(S, task);
  if (!p.done) return no('Задание ещё не выполнено');
  const reward = T.taskReward(S, kind, tn);
  task.claimed = true; addCash(S, reward); if (kind === 'weekly') addDia(S, C.DIA_WEEKLY);
  return { ok: true, amount: reward, msg: 'Награда за задание: +' };
}

// История чистой прибыли для графика
export function sampleHistory(S, tn) {
  S.hist.push(E.ips(S, tn));
  if (S.hist.length > C.HISTORY_POINTS) S.hist.splice(0, S.hist.length - C.HISTORY_POINTS);
}

// Торговые связи (Города → Маршруты). Все линии бесплатны. Активна одна; переключение раз в 30 минут (по доверенному времени).
export function routeWait(S, tn) { return S.route.id ? Math.max(0, S.route.t + C.ROUTE_SWITCH_MS - tn) : 0; }
export function routeDelta(S, id, tn) { // ожидаемое изменение чистого дохода в секунду при переключении на линию id
  const T = JSON.parse(JSON.stringify(S)); T.route = { id, t: S.route.t, got: { ...S.route.got } };
  return E.ips(T, tn) - E.ips(S, tn);
}
export function activateRoute(S, id, tn) {
  const line = C.ROUTES.find((r) => r.id === id);
  if (!line) return no('Неизвестная линия');
  if (S.route.id === id) return no('Эта линия уже работает');
  const miss = E.routeNeeds(S, line);
  if (miss.cities) return no('Сначала откройте города линии');
  if (miss.biz) return no('Нужен бизнес этой отрасли с менеджером');
  const w = routeWait(S, tn);
  if (w > 0) return no('Линию можно менять раз в 30 минут', { m: Math.ceil(w / 60000) });
  S.route.id = id; S.route.t = tn; S.route.got[id] = 1;
  return ok('Линия включена');
}
