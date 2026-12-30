// Интерфейс. Логика не здесь: все действия вызывают функции из game.js, расчёты берутся из economy.js.
// Все тексты для игрока проходят через t(): ключ — русская фраза, английский перевод лежит в i18n.js.
import * as C from './config.js';
import * as E from './economy.js';
import * as G from './game.js';
import { fmt, fmtMult } from './format.js';
import { load, save, encode, exportCode, importCode } from './state.js';
import { t, setLang, detectLang, LANG_LIST } from './i18n.js';
import * as NL from './north.js';
import { createNorthUI } from './northui.js';
import { icon } from './icons.js';
import { createSound } from './sound.js';
import * as TUT from './tutorial.js';
import * as M from './market.js';
import * as N from './news.js';
import * as WM from './worldmap.js';
import { createBilling, BILLING_MODE } from './billing.js';
import { createAds } from './ads.js';
import { createCloud, createClaudeCloud } from './cloud.js';

// Оплата и реклама идут через билинг и рекламный адаптер (src/billing.js, src/ads.js): пока тестовые.
const VERSION = '1.8.0';

function makeStorage() {
  try { const s = window.localStorage; s.setItem('__t', '1'); s.removeItem('__t'); return s; } catch (e) {
    const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
  }
}

export function startApp() {
  const storage = makeStorage();
  const loaded = load(storage, Date.now());
  let S = loaded.state;
  if (!S.lang) S.lang = detectLang(navigator.language || 'ru');
  setLang(S.lang);
  const auto = { acc: 0 };
  const sound = createSound(); sound.setEnabled(S.sound);
  let cloud = createCloud({ storage });
  const natives = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor.Plugins : null;
  const billing = createBilling(BILLING_MODE, undefined, undefined, { native: natives && natives.NativePurchases, verify: (tk, pid) => cloud.verifyPurchase(tk, pid) });
  const ads = createAds();
  // Общая блокировка рекламы для магазина и порта: два ролика одновременно не запускаются
  let rewardOpen = false;
  async function rewarded(strict = false) {
    if (rewardOpen) return { ok: false, reason: 'busy' };
    rewardOpen = true;
    try { return await ads.showRewarded(strict); } catch (e) { return { ok: false, reason: 'failed' }; } finally { rewardOpen = false; }
  }
  // Повторная проверка покупок, которые оплачены, но не были подтверждены сервером (нет связи и т. п.)
  async function retryPending() {
    let q = []; try { q = JSON.parse(storage.getItem('be_pending') || '[]'); } catch (e) { q = []; }
    if (!q.length || !cloud.signedIn || cloud.kind === 'claude') return;
    const keep = [];
    for (const it of q) { const v = await cloud.verifyPurchase(it.t, it.p); if (v.ok) { const x = G.grantPack(S, it.p, it.t); if (x.ok) toast(msgOf(x)); } else if (v.reason === 'network' || v.reason === 'auth') keep.push(it); }
    try { storage.setItem('be_pending', JSON.stringify(keep)); } catch (e) { /* не критично */ }
  }
  setTimeout(retryPending, 4000);
  let cloudRev = 0, cloudBusy = false, cloudNote = '', cloudHold = false;
  try { cloudRev = Math.max(0, Math.floor(Number(storage.getItem('be_cloud_rev')) || 0)); } catch (e) { cloudRev = 0; }
  const setRev = (n) => { cloudRev = n; try { storage.setItem('be_cloud_rev', String(n)); } catch (e) { /* не критично */ } };
  const now = () => Date.now();
  const tn = () => G.trustedNow(S, now());
  const $ = (i) => document.getElementById(i);
  const el = (tag, c, h) => { const e = document.createElement(tag); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const sec = (txt) => el('h2', 'sec', txt);
  const msgOf = (r) => (r && r.msg ? t(r.msg, r.vars) : '');
  let qty = 1, tab = 'biz', views = {}, tabs = $('tabs'), citySel = 'home';
  const persist = () => { const ok = save(storage, S, now()); tick(true); return ok; };
  const NU = createNorthUI({ S: () => S, tn, now, el, toast, sound, persist, tick: (f) => tick(f), setTab: (id) => setTab(id), rewarded, ads, focusRow: (k) => focusRow(k), applySkin: () => applySkin() });

  function applySkin() {
    if (S.skin === 'polar' && !S.coll.theme) S.skin = '';
    if (S.skin) document.documentElement.setAttribute('data-skin', S.skin); else document.documentElement.removeAttribute('data-skin');
    document.documentElement.classList.toggle('calm', !!S.calm);
  }
  function toast(msg) { if (!msg) return; const n = $('toast'); n.textContent = msg; n.hidden = false; n.classList.remove('in'); void n.offsetWidth; n.classList.add('in'); clearTimeout(toast.h); toast.h = setTimeout(() => { n.hidden = true; }, 3400); }
  function floatText(x, y, txt) { const f = el('div', 'float', txt); f.style.left = x + 'px'; f.style.top = y + 'px'; document.body.appendChild(f); setTimeout(() => f.remove(), 900); }
  function flash(node) { node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash'); }
  function act(r, row) {
    if (r && r.msg && r.msg !== 'Награда: +') toast(msgOf(r));
    if (r) { sound.play(r.ok ? 'buy' : 'error'); if (r.ok && row) flash(row); }
    tick(true); return r;
  }

  const TABS = [['biz', 'Бизнесы'], ['fin', 'Финансы'], ['up', 'Развитие'], ['city', 'Города'], ['goal', 'Цели'], ['ipo', 'Биржа'], ['shop', 'Магазин']];
  const TAB_ICON = { biz: 't_biz', fin: 't_fin', up: 't_up', city: 't_city', goal: 't_goal', ipo: 't_ipo', shop: 't_shop' };
  function setTab(id) {
    tab = id; try { history.replaceState(null, '', '#' + id); } catch (e) { /* не критично */ }
    [].forEach.call(tabs.children, (b) => b.setAttribute('aria-selected', b.dataset.id === id));
    const m = $('view'); m.innerHTML = ''; m.appendChild(views[id].root); m.classList.remove('view-in'); void m.offsetWidth; m.classList.add('view-in');
    if (views[id].upd) views[id].upd(); window.scrollTo(0, 0);
    if (TUT.advance(S, { tab })) renderTutorial();
  }

  /* ---- Бизнесы ---- */
  function buildBiz() {
    const root = el('div'), tools = el('div', 'tools', t('Покупка:') + ' '), seg = el('div', 'seg');
    const hero = NU.hero(); root.appendChild(hero.root);
    [1, 10, 100, 'max'].forEach((q) => { const b = el('button', '', q === 'max' ? t('Макс') : '×' + q); b.type = 'button'; b.onclick = () => { qty = q; upd(); }; b.dataset.q = q; seg.appendChild(b); });
    tools.appendChild(seg); tools.appendChild(el('span', '', t('Без менеджера бизнес даёт 50% дохода. Доход показан чистый: после зарплат, обслуживания и налога'))); root.appendChild(tools);
    const list = el('div', 'list'); root.appendChild(list); const rows = [];
    C.VENTURES.forEach((v) => {
      const r = el('div', 'row v', '<div class="ico">' + icon(v.id, 26) + '</div><div><h3>' + t(v.n) + '</h3><p>' + t('Куплено:') + ' <span class="n o">0</span> · <span class="n i">0</span>' + t('/сек') + '</p><p class="ms"></p></div><button class="buy b1" type="button"></button><div class="bar"><i></i></div><div class="mini"><button class="buy bm" type="button"></button><button class="buy bs" type="button"></button></div>');
      r.querySelector('.b1').onclick = () => { const n = qty === 'max' ? E.maxAffordable(S, v) : qty; act(G.buyVenture(S, v.id, n), r); };
      r.querySelector('.bm').onclick = () => act(G.hireManager(S, v.id), r);
      r.querySelector('.bs').onclick = () => act(G.hireStaff(S, v.id), r);
      r.dataset.row = 'v:' + v.id; list.appendChild(r); rows.push([v, r]);
    });
    const teaser = el('div', 'note'); root.appendChild(teaser);
    /* Премиум-бизнесы */
    root.appendChild(sec(t('Премиум-бизнесы')));
    root.appendChild(el('div', 'note', t('Дорогие объекты за обычный капитал: без алмазов, рекламы и реальных платежей. Их доход не зависит от общих множителей и рекламы, он растёт от расширений и от открытых городов своей отрасли (×{m} за город). При IPO они продаются вместе с компанией.', { m: C.CITY_SPEC })));
    const plist = el('div', 'list'); root.appendChild(plist); const prem = [];
    C.PREMIUM.forEach((p) => {
      const r = el('div', 'row v prem', '<div class="ico">' + icon(p.icon, 26) + '</div><div><h3>' + t(p.n) + '</h3><p class="pcat">★ ' + t(C.CAT_NAMES[p.cat]) + ' ×' + C.CITY_SPEC + '</p><p class="pcond"></p><p class="pst"></p><p class="pnx"></p></div><button class="buy b1" type="button"></button>');
      r._lv = 0; r._lock = 0;
      r.querySelector('.b1').onclick = () => { // защита от двойного нажатия: короткая пауза после покупки и проверка уровня, который игрок видел на карточке
        if (now() < r._lock) return;
        const res = G.buyPremium(S, p.id, r._lv); if (res.ok) r._lock = now() + 800;
        act(res, r);
      };
      r.dataset.row = 'pr:' + p.id; plist.appendChild(r); prem.push([p, r]);
    });
    function updPremium() {
      const rk = E.rankIndex(S);
      prem.forEach(([p, r]) => {
        const lv = E.premiumLevel(S, p.id), max = E.premiumMax(), miss = E.premiumMissing(S, p), next = E.premiumNextPrice(S, p), b = r.querySelector('.b1');
        r._lv = lv;
        const cond = []; if (p.rank) cond.push(t('звание «{r}»', { r: C.RANKS[p.rank].n })); if (p.cities) cond.push(t('открытых городов: {n}', { n: p.cities }));
        r.querySelector('.pcond').textContent = t('Условие открытия: {c}', { c: cond.length ? cond.join(', ') : t('нет') });
        const pst = r.querySelector('.pst'), pnx = r.querySelector('.pnx');
        if (lv === 0) {
          const lack = []; if (miss.rank) lack.push(t('звание «{r}» (сейчас «{c}»)', { r: C.RANKS[miss.rank].n, c: C.RANKS[rk].n })); if (miss.cities) lack.push(t('ещё городов: {n} (открыто {k} из {m})', { n: miss.cities, k: E.cityCount(S), m: p.cities }));
          pst.textContent = lack.length ? t('Не хватает: {x}', { x: lack.join(', ') }) : t('Откроется чистая прибыль: {i}/сек', { i: fmt(E.premiumNetAt(S, p, 1), 2) });
          pnx.textContent = t('Окупаемость: около {h} ч начисляемого дохода', { h: p.hours });
        } else {
          pst.textContent = t('Чистая прибыль: {i}/сек · уровень {l} из {m}', { i: fmt(E.premiumNet(S, p), 2), l: lv, m: max });
          pnx.textContent = next === null ? t('Все расширения куплены') : t('Расширение {n} из {k}: прибыль +{d}/сек', { n: lv, k: max - 1, d: fmt(E.premiumNetAt(S, p, lv + 1) - E.premiumNet(S, p), 2) });
        }
        if (next === null) { b.textContent = t('Максимум'); b.disabled = true; b.className = 'buy b1'; }
        else {
          const can = (lv > 0 || E.premiumUnlocked(S, p)) && S.cash >= next;
          b.innerHTML = (lv === 0 ? t('Купить') : t('Расширить')) + '<small>' + fmt(next) + '</small>'; b.disabled = !can; b.className = 'buy b1' + (can ? ' ready' : '');
        }
      });
    }
    function upd() {
      updPremium();
      const vis = E.visibleCount(S);
      teaser.textContent = vis < C.VENTURES.length ? t('Ещё бизнесов: {n}. Новые откроются, когда вы купите самые дорогие из доступных.', { n: C.VENTURES.length - vis }) : t('Все бизнесы открыты.');
      [].forEach.call(seg.children, (b) => b.setAttribute('aria-pressed', String(b.dataset.q) === String(qty)));
      const g = E.gmult(S, tn());
      rows.forEach(([v, r], i) => {
        r.hidden = i >= vis; if (i >= vis) return;
        const o = S.owned[v.id] || 0, n = qty === 'max' ? Math.max(1, E.maxAffordable(S, v)) : qty, c = E.venturePrice(S, v, n), can = S.cash >= c;
        r.querySelector('.o').textContent = o; r.querySelector('.i').textContent = fmt(E.ventureIncome(S, v) * g, 1);
        const nx = C.MILESTONES.filter((m) => m > o)[0];
        r.querySelector('.ms').textContent = nx ? t('До ×2 дохода: ещё {n}', { n: nx - o }) : t('Все бонусы получены');
        const prev = C.MILESTONES.filter((m) => m <= o).pop() || 0;
        r.querySelector('.bar i').style.width = nx ? ((o - prev) / (nx - prev) * 100) + '%' : '100%';
        const b = r.querySelector('.b1'); b.innerHTML = t('Купить') + ' ×' + n + '<small>' + fmt(c) + '</small>'; b.disabled = !can; b.className = 'buy b1' + (can ? ' ready' : '');
        const bm = r.querySelector('.bm'), mc = E.managerPrice(v);
        if (S.mgr[v.id]) { bm.textContent = t('Менеджер нанят'); bm.disabled = true; bm.className = 'buy bm'; }
        else { bm.innerHTML = t('Нанять менеджера') + ' · ' + fmt(mc); bm.disabled = !(o > 0 && S.cash >= mc); bm.className = 'buy bm' + (!bm.disabled ? ' ready' : ''); }
        const bs = r.querySelector('.bs'), l = S.staff[v.id] || 0, sc = E.staffPrice(S, v);
        if (l >= C.STAFF_MAX) { bs.textContent = t('Персонал: максимум'); bs.disabled = true; bs.className = 'buy bs'; }
        else { bs.innerHTML = t('Персонал') + ' ' + l + '/' + C.STAFF_MAX + ' (' + t('+20% дохода, зарплата 4%') + ') · ' + fmt(sc); bs.disabled = !(o > 0 && S.cash >= sc); bs.className = 'buy bs' + (!bs.disabled ? ' ready' : ''); }
      });
    }
    views.biz = { root, upd: () => { upd(); hero.upd(); } };
  }

  /* ---- Финансы ---- */
  function buildFin() {
    const root = el('div');
    const p = el('div', 'panel', '<h2>' + t('Отчёт о прибыли (в секунду)') + '</h2><div class="fin"></div><p class="note2"></p>'); root.appendChild(p);
    const g = el('div', 'panel', '<h2>' + t('Динамика чистой прибыли') + '</h2><svg class="spark" viewBox="0 0 300 70" preserveAspectRatio="none" role="img" aria-label="' + t('График чистой прибыли') + '"><polyline fill="none" stroke="currentColor" stroke-width="2" points=""/></svg><p class="note2">' + t('Точка каждые {n} с.', { n: C.HISTORY_STEP_SEC }) + '</p>'); root.appendChild(g);
    const bk = el('div', 'panel', '<h2>' + t('Банк') + '</h2><p>' + t('Вклад растёт на 2% в час и защищён от штрафов событий. Кредит даёт деньги сразу, но растёт на 4% в час, берёт комиссию 5% и пока он не погашен, доход ×0.9. Оба лимита зависят от вашего дохода. При IPO банк обнуляется.') + '</p><div class="fin bkinfo"></div><div class="mini bkbtns"></div>'); root.appendChild(bk);
    const bb = bk.querySelector('.bkbtns'), mk = (label, fn) => { const b = el('button', 'buy', label); b.type = 'button'; b.onclick = fn; bb.appendChild(b); return b; };
    const bact = (r) => { if (r.ok && r.amount) toast(t(r.msg) + fmt(r.amount)); else toast(msgOf(r)); sound.play(r.ok ? 'buy' : 'error'); tick(true); };
    const bDep = mk(t('Внести всё возможное'), () => bact(G.bankDeposit(S, 'all', tn())));
    const bWd = mk(t('Снять вклад'), () => bact(G.bankWithdraw(S, tn())));
    const bLoan = mk(t('Взять кредит'), () => bact(G.bankBorrow(S, tn())));
    const bRep = mk(t('Погасить долг'), () => bact(G.bankRepay(S, tn())));
    const rep = NU.report(); root.appendChild(rep.root);
    const st = el('div', 'panel', '<h2>' + t('Статистика') + '</h2><div class="stats"></div>'); root.appendChild(st);
    const line = (a, b, c) => '<div class="frow' + (c ? ' ' + c : '') + '"><span>' + a + '</span><b>' + b + '</b></div>';
    function upd() {
      const b = E.breakdown(S, tn());
      p.querySelector('.fin').innerHTML = line(t('Валовый доход'), fmt(b.gross, 1)) + line(t('Зарплаты персонала'), '−' + fmt(b.salaries, 1), 'neg') + line(t('Обслуживание') + ' (' + Math.round(E.maintRate(S) * 100) + '%)', '−' + fmt(b.maint, 1), 'neg')
        + line(t('Налог') + ' (' + Math.round(E.taxRate(S) * 100) + '%)', '−' + fmt(b.tax, 1), 'neg') + (b.rent > 0 ? line(t('Аренда недвижимости'), '+' + fmt(b.rent, 1)) : '') + line(t('Чистая прибыль'), fmt(b.net, 1), 'tot')
        + (b.prem > 0 ? line(t('в том числе премиум-бизнесы (после расходов и налога)'), fmt(b.premNet, 1)) : '')
        + (b.route > 0 ? line(t('в том числе торговая связь (+3% отрасли)'), '+' + fmt(b.route, 1)) : '') + (b.nl ? line(t('Северное сияние: постоянный множитель'), '×1.03') : '');
      p.querySelector('.note2').textContent = t('Расходы и налог снижаются улучшениями. Общий множитель:') + ' ' + fmtMult(b.mult);
      const tt = tn(), bkv = S.bank;
      bk.querySelector('.bkinfo').innerHTML = line(t('Вклад'), fmt(bkv.dep) + ' / ' + fmt(E.depositCap(S, tt))) + line(t('Долг'), fmt(bkv.debt), bkv.debt > 0 ? 'neg' : '') + line(t('Лимит кредита'), fmt(E.loanCap(S, tt)));
      bDep.disabled = S.cash <= 0 || bkv.dep >= E.depositCap(S, tt); bWd.disabled = bkv.dep <= 0; bLoan.disabled = E.loanCap(S, tt) - bkv.debt / (1 + C.LOAN_FEE) <= 1; bRep.disabled = bkv.debt <= 0 || S.cash <= 0;
      [bDep, bWd, bLoan, bRep].forEach((x) => { x.className = 'buy' + (x.disabled ? '' : ' ready'); });
      const h = S.hist.concat([b.net]), mx = Math.max.apply(null, h.concat([1e-9]));
      g.querySelector('polyline').setAttribute('points', h.map((v, i) => (h.length > 1 ? i / (h.length - 1) * 300 : 300).toFixed(1) + ',' + (68 - v / mx * 64).toFixed(1)).join(' '));
      st.querySelector('.stats').innerHTML = line(t('Звание'), t(C.RANKS[E.rankIndex(S)].n)) + line(t('Заработано за всё время'), fmt(S.total)) + line(t('Заработано в этой компании'), fmt(S.run))
        + line(t('Куплено бизнесов'), fmt(S.stats.bought)) + line(t('Нанято сотрудников'), fmt(S.stats.hired)) + line(t('Нажатий «Работать»'), fmt(S.clicks)) + line(t('Решений по событиям'), fmt(S.stats.events)) + line(t('IPO проведено'), S.ipos);
    }
    views.fin = { root, upd: () => { upd(); rep.upd(); } };
  }

  /* ---- Улучшения ---- */
  function buildUp() {
    const root = el('div'), list = el('div', 'list'); root.appendChild(list); const rows = [];
    C.UPGRADES.forEach((u) => {
      const r = el('div', 'row', '<div><h3>' + t(u.n) + '</h3><p>' + t(u.d) + '</p></div><button class="buy" type="button"></button>');
      r.querySelector('.buy').onclick = () => act(G.buyUpgrade(S, u.id), r); r.dataset.row = 'u:' + u.id; list.appendChild(r); rows.push([u, r]);
    });
    function upd() {
      rows.forEach(([u, r]) => { const b = r.querySelector('.buy'), had = S.ups[u.id]; r.classList.toggle('done', !!had);
        b.innerHTML = had ? t('Куплено') : t('Купить') + '<small>' + fmt(u.cost) + '</small>'; b.disabled = !!had || S.cash < u.cost; b.className = 'buy' + (!had && S.cash >= u.cost ? ' ready' : ''); });
    }
    views.up = { root, upd };
  }

  /* ---- Города ---- */
  const hqText = (h) => (h.t === 'tax' ? t('Налог −{n}%', { n: Math.round(h.v * 100) }) : h.t === 'maint' ? t('Обслуживание −{n}%', { n: Math.round(h.v * 100) }) : h.t === 'sal' ? t('Зарплаты −{n}%', { n: Math.round(h.v * 100) })
    : h.t === 'click' ? t('Кнопка «Работать» ×{n}', { n: h.v }) : t('Доход всех бизнесов ×{n}', { n: h.v }));
  function buildCity() {
    const root = el('div');
    root.appendChild(el('div', 'note', t('Нажмите на город на карте. Открытый город даёт ×1.25 к доходу всех бизнесов и ×1.5 бизнесам своей отрасли; в нём можно открывать филиалы ваших бизнесов, а один из городов сделать штаб-квартирой. Города и штаб сохраняются после IPO, филиалы продаются при IPO.')));
    const sv = '<svg class="wmap" viewBox="' + [WM.VIEW.x, WM.VIEW.y, WM.VIEW.w, WM.VIEW.h].join(' ') + '" role="img" aria-label="' + t('Карта городов') + '"><path class="land" d="' + WM.landPath() + '"/>';
    const mapBox = el('div', 'mapbox', sv + '</svg>'); root.appendChild(mapBox);
    const svg = mapBox.querySelector('svg'), NS = 'http://www.w3.org/2000/svg', marks = {};
    let sel = citySel === 'home' || C.CITIES.some((c) => c.id === citySel) ? citySel : C.HOME.id;
    [C.HOME].concat(C.CITIES).forEach((c) => {
      const [x, y] = WM.projectCity(c), g = document.createElementNS(NS, 'g'); g.setAttribute('class', c.id === 'home' ? 'city home' : 'city'); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', t(c.n));
      g.innerHTML = '<circle class="hit" cx="' + x + '" cy="' + y + '" r="9"/><circle class="ring" cx="' + x + '" cy="' + y + '" r="5.5"/><circle class="dot" cx="' + x + '" cy="' + y + '" r="3"/>';
      g.onclick = () => select(c.id); g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(c.id); } };
      svg.appendChild(g); marks[c.id] = g;
    });
    const chips = el('div', 'chips'); root.appendChild(chips);
    [C.HOME].concat(C.CITIES).forEach((c) => { const b = el('button', 'chip', t(c.n)); b.type = 'button'; b.dataset.id = c.id; b.onclick = () => select(c.id); chips.appendChild(b); });
    const panel = el('div', 'panel cpanel'); root.appendChild(panel);
    let brRows = [], headBtns = null;
    function select(id) { sel = id; citySel = id; renderPanel(); upd(); }
    function renderPanel() {
      if (sel === 'home') {
        panel.innerHTML = '<h2>' + icon('t_city', 20) + ' ' + t(C.HOME.n) + '</h2><p>' + t('Здесь началась ваша империя: главные бизнесы работают отсюда. Города на карте добавляют к ним множитель дохода и филиалы.') + '</p><p class="hmst"></p><button class="buy ready hb" type="button">' + t('К бизнесам') + '</button>';
        panel.querySelector('.hb').onclick = () => setTab('biz'); brRows = []; return;
      }
      const c = C.CITIES.find((x) => x.id === sel);
      panel.innerHTML = '<button class="ghost bhome" type="button">↩ ' + t('Вернуться в родной город') + '</button>' + '<h2>' + icon('t_city', 20) + ' ' + t(c.n) + '</h2><p>' + t('Доход всех бизнесов ×1.25') + ' · ' + t(C.CAT_NAMES[c.spec]) + ' ×' + C.CITY_SPEC + '</p><p>' + t('Штаб-квартира:') + ' ' + hqText(c.hq) + '</p><div class="mini"><button class="buy bo" type="button"></button><button class="buy bq" type="button"></button></div><h2 class="sec">' + t('Филиалы') + '</h2><p class="bnote"></p><div class="list blist"></div>';
      panel.querySelector('.bhome').onclick = () => { select('home'); mapBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
      panel.querySelector('.bo').onclick = () => act(G.buyCity(S, c.id), panel);
      panel.querySelector('.bq').onclick = () => act(G.setHq(S, c.id, tn()), panel);
      const bl = panel.querySelector('.blist'); brRows = [];
      C.VENTURES.forEach((v) => {
        const r = el('div', 'row v', '<div class="ico">' + icon(v.id, 26) + '</div><div><h3>' + t(v.n) + (v.cat === c.spec ? ' <span class="price">★ ×' + C.BRANCH_SPEC + '</span>' : '') + '</h3><p>' + t('Филиалов:') + ' <span class="n o">0</span>/' + C.BRANCH_MAX + ' · <span class="n i">0</span>' + t('/сек') + '</p></div><button class="buy b1" type="button"></button>');
        r.querySelector('.b1').onclick = () => act(G.buyBranch(S, c.id, v.id, 1), r);
        bl.appendChild(r); brRows.push([v, r]);
      });
    }
    function upd() {
      const tt = tn(), g = E.gmult(S, tt), c = C.CITIES.find((x) => x.id === sel);
      [C.HOME].concat(C.CITIES).forEach((x) => { const m = marks[x.id]; m.classList.toggle('open', !!S.cities[x.id]); m.classList.toggle('hq', S.hq === x.id); m.classList.toggle('sel', sel === x.id); });
      [].forEach.call(chips.children, (b) => { b.classList.toggle('on', b.dataset.id === sel); b.classList.toggle('open', b.dataset.id === 'home' || !!S.cities[b.dataset.id]); });
      if (sel === 'home') { const hs = panel.querySelector('.hmst'); if (hs) hs.textContent = t('Открыто бизнесов: {n} · открыто городов: {k}', { n: Object.values(S.owned).filter((x) => x > 0).length, k: Object.keys(S.cities).length }); return; }
      const had = !!S.cities[c.id], bo = panel.querySelector('.bo'), q = panel.querySelector('.bq'), cost = E.hqCost(S, tt);
      bo.hidden = had; bo.innerHTML = t('Открыть город') + '<small>' + fmt(c.cost) + '</small>'; bo.disabled = S.cash < c.cost; bo.className = 'buy bo' + (!bo.disabled ? ' ready' : '');
      q.hidden = !had;
      if (S.hq === c.id) { q.textContent = t('Здесь штаб-квартира'); q.disabled = true; q.className = 'buy bq'; }
      else { const free = !S.hq; q.innerHTML = free ? t('Сделать штаб-квартирой · бесплатно') : t('Перенести штаб-квартиру сюда') + ' · ' + fmt(cost); q.disabled = !free && S.cash < cost; q.className = 'buy bq' + (!q.disabled ? ' ready' : ''); }
      const avail = C.VENTURES.filter((v) => E.branchAvailable(S, v)).length;
      panel.querySelector('.bnote').textContent = !had ? t('Откройте город, чтобы строить в нём филиалы.') : avail ? t('Филиал не требует менеджера. Доход филиала {n}% от домашнего бизнеса, в городе своей отрасли ×{m}. Всего филиалов: {k}.', { n: Math.round(C.BRANCH_INC * 100), m: C.BRANCH_SPEC, k: E.branchTotal(S) }) : t('Сначала купите бизнесы на вкладке «Бизнесы»: филиалы открываются только для них.');
      brRows.forEach(([v, r]) => {
        const ok = had && E.branchAvailable(S, v); r.hidden = !ok; if (!ok) return;
        const o = E.branchCount(S, c.id, v.id), pr = E.branchPrice(S, c.id, v, 1), maxed = o >= C.BRANCH_MAX, b = r.querySelector('.b1');
        r.querySelector('.o').textContent = o; r.querySelector('.i').textContent = fmt(E.branchGrossFor({ ...S, br: { [c.id]: { [v.id]: o } }, cities: { [c.id]: 1 } }, v) * g * (1 - E.maintRate(S)) * (1 - E.taxRate(S)), 1);
        b.innerHTML = maxed ? t('Максимум') : t('Купить') + '<small>' + fmt(pr) + '</small>'; b.disabled = maxed || S.cash < pr; b.className = 'buy b1' + (!b.disabled ? ' ready' : '');
      });
    }
    renderPanel();
    const rt = NU.routes(); root.appendChild(rt.root);
    root.appendChild(sec(t('Недвижимость')));
    const pnote = el('div', 'note'); root.appendChild(pnote);
    const plist = el('div', 'list'); root.appendChild(plist); const prows = [];
    C.PROPERTIES.forEach((p) => {
      const r = el('div', 'row v', '<div class="ico">' + icon('estate', 26) + '</div><div><h3>' + t(p.n) + '</h3><p>' + t('Куплено:') + ' <span class="n o">0</span>/' + C.PROP_MAX + ' · ' + t('аренда') + ' <span class="n i">0</span>' + t('/сек') + '</p></div><button class="buy b1" type="button"></button>');
      r.querySelector('.b1').onclick = () => act(G.buyProperty(S, p.id, 1), r);
      r.dataset.row = 'p:' + p.id; plist.appendChild(r); prows.push([p, r]);
    });
    const upd0 = upd;
    function updProp() {
      const un = E.propUnlocked(S), g = E.gmult(S, tn());
      pnote.textContent = un ? t('Аренда не облагается налогом и растёт вместе с общим множителем дохода, но медленнее него (в степени 0.4). Недвижимость продаётся при IPO вместе с компанией.') : t('Недвижимость откроется со званием «{r}» ({n} заработано).', { r: t(C.RANKS[C.PROP_RANK].n), n: fmt(C.RANKS[C.PROP_RANK].at) });
      prows.forEach(([p, r]) => {
        const o = S.prop[p.id] || 0, c = E.propPrice(S, p, 1), maxed = o >= C.PROP_MAX, b = r.querySelector('.b1');
        r.querySelector('.o').textContent = o; r.querySelector('.i').textContent = fmt(p.cost * C.RENT_YIELD * o * E.rentMult(S, tn()), 1);
        b.innerHTML = maxed ? t('Максимум') : t('Купить') + '<small>' + fmt(c) + '</small>'; b.disabled = !un || maxed || S.cash < c; b.className = 'buy b1' + (!b.disabled ? ' ready' : '');
      });
    }
    views.city = { root, upd: () => { upd0(); updProp(); rt.upd(); }, select };
  }

  /* ---- Цели ---- */
  function buildGoal() {
    const root = el('div');
    const dp = el('div', 'panel', '<h2>' + t('Ежедневная награда') + '</h2><p class="ds"></p>'), db = el('button', 'cta', t('Забрать')); db.type = 'button'; dp.appendChild(db); root.appendChild(dp);
    db.onclick = () => { const r = G.claimDaily(S, tn()); if (r.ok) { toast(t('Награда: +') + fmt(r.amount)); sound.play('ok'); } else toast(msgOf(r)); tick(true); };
    const nlc = NU.collection(); root.appendChild(nlc.root);
    const rp = el('div', 'panel', '<h2>' + t('Соперник: Корпорация «Омега»') + '</h2><p>' + t('Конкурент растёт вслед за вами. Поглотите его, и ваш доход вырастет ×1.3 навсегда.') + '</p><div class="race"><span>' + t('Вы') + '</span><div class="track"><i class="me"></i></div><b class="mv"></b><span>' + t('Омега') + '</span><div class="track r"><i class="rv"></i></div><b class="ov"></b></div>');
    const rb = el('button', 'cta', t('Поглотить')); rb.type = 'button'; rp.appendChild(rb); root.appendChild(rp);
    rb.onclick = () => act(G.acquireRival(S));
    const tp = el('div'); root.appendChild(tp); const taskBtns = []; let tasksKey = '';
    function renderTasks() {
      tp.innerHTML = ''; taskBtns.length = 0;
      [['daily', 'Задания дня', 1], ['weekly', 'Задания недели', 2]].forEach(([kind, title, rk]) => {
        const list = S[kind].list; tp.appendChild(sec(t(title)));
        if (!list.length) { tp.appendChild(el('div', 'note', t('Откроются со званием «{r}» ({n} заработано).', { r: t(C.RANKS[rk].n), n: fmt(C.RANKS[rk].at) }))); return; }
        const l = el('div', 'list'); tp.appendChild(l);
        list.forEach((task, i) => {
          const r = el('div', 'row', '<div><h3></h3><p class="tp"></p><div class="bar"><i></i></div></div><button class="buy" type="button"></button>'); l.appendChild(r);
          r.querySelector('.buy').onclick = () => { const x = G.claimTask(S, kind, i, tn()); toast(x.ok ? t('Награда за задание: +') + fmt(x.amount) : msgOf(x)); sound.play(x.ok ? 'ok' : 'error'); tick(true); };
          taskBtns.push({ kind, task, r, b: r.querySelector('.buy') });
        });
      });
      updTasks();
    }
    function updTasks() {
      const tt = tn();
      taskBtns.forEach(({ kind, task, r, b }) => {
        const p = G.taskProgress(S, task); r.querySelector('h3').textContent = t(p.def.n); r.querySelector('.tp').textContent = fmt(p.cur) + ' / ' + fmt(task.target);
        r.querySelector('.bar i').style.width = Math.min(100, p.cur / task.target * 100) + '%'; r.classList.toggle('done', task.claimed);
        b.disabled = task.claimed || !p.done; b.className = 'buy' + (p.done && !task.claimed ? ' ready' : '');
        b.innerHTML = task.claimed ? t('Получено') : p.done ? t('Забрать') + '<small>+' + fmt(G.taskRewardOf(S, kind, tt)) + '</small>' : t('В процессе');
      });
    }
    root.appendChild(sec(t('Достижения (каждое +2% к доходу навсегда)')));
    const al = el('div', 'list'); root.appendChild(al); const arows = [];
    C.ACHIEVEMENTS.forEach((a) => { const r = el('div', 'row', '<div><h3>' + t(a.n) + '</h3><p>' + t(a.d) + '</p></div><span class="n st"></span>'); al.appendChild(r); arows.push([a, r]); });
    function upd() {
      nlc.upd();
      const tt = tn(), can = G.canClaimDaily(S, tt);
      const key = S.daily.key + '|' + S.weekly.key + '|' + S.daily.list.length + '|' + S.weekly.list.length; if (key !== tasksKey) { tasksKey = key; renderTasks(); } else updTasks();
      dp.querySelector('.ds').innerHTML = can
        ? t('Серия дней:') + ' <b>' + S.streak + '</b>. ' + t('Сегодня:') + ' <b>+' + fmt(E.dailyAmount(S, tt, (G.dateKey(tt - 864e5) === S.lastDaily ? Math.min(S.streak + 1, 7) : 1))) + '</b>' + (S.pass > tt ? ' ' + t('(двойная с пропуском)') : '')
        : t('Награда получена. Возвращайтесь завтра: серия') + ' <b>' + S.streak + '</b>';
      db.disabled = !can;
      const mx = Math.max(S.rival, S.run, 1);
      rp.querySelector('.me').style.width = Math.min(100, S.run / mx * 100) + '%'; rp.querySelector('.rv').style.width = Math.min(100, S.rival / mx * 100) + '%';
      rp.querySelector('.mv').textContent = fmt(S.run); rp.querySelector('.ov').textContent = fmt(S.rival);
      rb.textContent = t('Поглотить за') + ' ' + fmt(S.rival) + (S.acq ? ' (' + t('уже:') + ' ' + S.acq + ')' : ''); rb.disabled = S.cash < S.rival;
      arows.forEach(([a, r]) => { const done = S.ach[a.id]; const st = r.querySelector('.st'); st.textContent = done ? t('Получено') : ''; st.className = 'n st' + (done ? ' ok' : ''); });
    }
    views.goal = { root, upd, dot: () => G.canClaimDaily(S, tn()) || [S.daily, S.weekly].some((k) => k.list.some((x) => !x.claimed && G.taskProgress(S, x).done)) };
  }

  /* ---- IPO ---- */
  function buildIpo() {
    const root = el('div');
    const p = el('div', 'panel', '<h2>' + t('Выход на биржу (IPO)') + '</h2><p>' + t('Продайте компанию и начните заново с инвесторами. Каждый инвестор даёт +2% к доходу навсегда. Города, достижения, VIP, пропуск и скины сохраняются.') + '</p><p>' + t('Инвесторов сейчас:') + ' <b id="inv">0</b> · ' + t('IPO проведено:') + ' <b id="ipos">0</b></p><p>' + t('Заработано в этой компании:') + ' <b id="run">0</b></p><p>' + t('Вы получите инвесторов:') + ' <b id="gain">0</b> ' + t('(первый нужен за 1 M)') + '</p>');
    const sell = el('p', 'note2 sell'); p.appendChild(sell);
    const go = el('button', 'cta', t('Провести IPO')); go.type = 'button'; p.appendChild(go);
    const cancel = el('button', 'ghost', t('Отмена')); cancel.type = 'button'; cancel.hidden = true; p.appendChild(cancel); root.appendChild(p);
    let armed = 0; // до какого времени (мс) ждём подтверждения IPO
    go.onclick = () => { // IPO необратимо: первое нажатие показывает, что продаётся, второе подтверждает
      if (now() < armed) { armed = 0; act(G.ipo(S)); upd(); return; }
      armed = now() + 20000; upd();
    };
    cancel.onclick = () => { armed = 0; upd(); };
    /* Биржа: акции и график, покупка на долю лимита, продажа пакета */
    const mp = el('div', 'panel', '<h2>' + t('Биржа') + '</h2><p class="mnote"></p><div class="mtop"></div>'); root.appendChild(mp);
    const mnote = mp.querySelector('.mnote'), mtop = mp.querySelector('.mtop'), mrows = [];
    const trade = (r) => { if (r.ok) toast(t(r.msg) + fmt(r.amount) + (r.profit !== undefined ? ' (' + (r.profit >= 0 ? '+' : '−') + fmt(Math.abs(r.profit)) + ')' : '')); else toast(msgOf(r)); sound.play(r.ok ? 'buy' : 'error'); tick(true); };
    C.STOCKS.forEach((s) => {
      const r = el('div', 'row stk', '<div><h3>' + t(s.n) + ' <span class="price pc"></span></h3><p class="si"></p><svg class="spark sm" viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.6" points=""/></svg></div><div class="sbtns"><button class="buy b25" type="button"></button><button class="buy bmax" type="button"></button><button class="buy bsell" type="button"></button></div>');
      const cap25 = () => M.portfolioCap(S, tn()) * 0.25;
      r.querySelector('.b25').onclick = () => trade(G.buyStock(S, s.id, cap25(), tn()));
      r.querySelector('.bmax').onclick = () => trade(G.buyStock(S, s.id, 'max', tn()));
      r.querySelector('.bsell').onclick = () => trade(G.sellStock(S, s.id, 1));
      mp.appendChild(r); mrows.push([s, r]);
    });
    function updMarket() {
      const un = M.unlocked(S), tt = tn();
      mnote.textContent = un ? t('Цены меняются, пока игра открыта. Покупка дороже на 1%, продажа дешевле на 1%. Лимит портфеля зависит от дохода. Дивиденды идут сами. При IPO акции продаются вместе с компанией.') : t('Биржа откроется со званием «{r}» ({n} заработано).', { r: t(C.RANKS[C.STOCK_RANK].n), n: fmt(C.RANKS[C.STOCK_RANK].at) });
      mtop.innerHTML = un ? t('Портфель:') + ' <b>' + fmt(M.portfolioValue(S)) + ' / ' + fmt(M.portfolioCap(S, tt)) + '</b> · ' + t('Дивиденды:') + ' <b>+' + fmt(M.dividendPerSec(S), 1) + t('/сек') + '</b>' : '';
      mrows.forEach(([s, r]) => {
        const p = S.stk.p[s.id], h = S.stk.h[s.id], mn = Math.min.apply(null, h), mx = Math.max.apply(null, h), sh = S.sh[s.id] || 0, val = sh * p, basis = S.basis[s.id] || 0;
        r.querySelector('.pc').textContent = fmt(p, 2) + ' (' + (p >= s.base ? '+' : '−') + Math.round(Math.abs(p / s.base - 1) * 100) + '%)';
        r.querySelector('.si').textContent = t(C.CAT_NAMES[s.cat]) + (sh > 0 ? ' · ' + t('Ваш пакет:') + ' ' + fmt(val) + (basis > 0 ? ' (' + (val >= basis ? '+' : '−') + fmt(Math.abs(val - basis)) + ')' : '') : '');
        r.querySelector('polyline').setAttribute('points', h.map((v, i) => (h.length > 1 ? i / (h.length - 1) * 120 : 120).toFixed(1) + ',' + (28 - (mx > mn ? (v - mn) / (mx - mn) : 0.5) * 26).toFixed(1)).join(' '));
        const b25 = r.querySelector('.b25'), bm = r.querySelector('.bmax'), bs = r.querySelector('.bsell');
        b25.textContent = t('Купить 25% лимита'); bm.textContent = t('Купить на всё'); bs.textContent = t('Продать всё');
        b25.disabled = bm.disabled = !un || S.cash < 1; bs.disabled = sh <= 0;
        [b25, bm, bs].forEach((x) => { x.className = 'buy ' + x.className.split(' ').filter((c) => c !== 'buy' && c !== 'ready').join(' ') + (x.disabled ? '' : ' ready'); });
      });
    }
    function upd() {
      updMarket();
      p.querySelector('#inv').textContent = S.inv; p.querySelector('#ipos').textContent = S.ipos; p.querySelector('#run').textContent = fmt(S.run);
      const g = E.ipoGain(S); p.querySelector('#gain').textContent = g; go.disabled = g < 1;
      const on = now() < armed && g >= 1;
      go.textContent = g < 1 ? t('Нужно заработать 1 M') : (on ? t('Подтвердить IPO') : t('Провести IPO')) + ' (+' + g + ')';
      go.className = 'cta' + (on ? ' ready' : ''); cancel.hidden = !on;
      sell.textContent = t('В продажу входят: бизнесы и персонал, недвижимость, филиалы, акции, вклад и долг, а также премиум-бизнесы и все их расширения (сейчас объектов: {n}, расширений: {k}). Открытые города сохраняются.', { n: E.premiumOwnedCount(S), k: E.premiumExpansionCount(S) });
      sell.className = 'note2 sell' + (on ? ' warn' : '');
    }
    views.ipo = { root, upd };
  }

  /* ---- Магазин ---- */
  function buildShop() {
    const root = el('div');
    const bal = el('div', 'panel', '<h2>' + icon('gem', 20) + ' ' + t('Алмазы') + ': <b class="dbal">0</b></h2><p>' + t('Вторая валюта. Бесплатно: достижения +{a}, звания +{r}, недельные задания +{w}, седьмой день серии +{s}, ролики рекламы. Лутбоксов и случайных наград нет: цена и результат всегда видны заранее.', { a: C.DIA_ACH, r: C.DIA_RANK, w: C.DIA_WEEKLY, s: C.DIA_STREAK7 }) + '</p>'); root.appendChild(bal);
    const liveAds = ads.mode === 'admob' && !ads.testing; // боевая реклама в приложении: ярлыки «тест» не нужны
    const hidePacks = !!natives && billing.mode === 'test'; // в приложении без настоящих платежей пакеты алмазов не показываем
    if (!liveAds || !hidePacks) root.appendChild(el('div', 'note', '<b>' + t('Тестовый режим.') + '</b> ' + t('Платежи и реклама имитируются: деньги не списываются. Реальная оплата будет подключена только с вашего разрешения.')));
    root.appendChild(sec(t('Бесплатно'))); const l0 = el('div', 'list'); root.appendChild(l0);
    const mkAd = (title, desc) => { const r = el('div', 'row', '<div><h3>' + title + (liveAds ? '' : ' <span class="price">' + t('тест') + '</span>') + '</h3><p>' + desc + '</p><p class="ads"></p></div><button class="buy" type="button"></button>'); l0.appendChild(r); return r; };
    const adRow = mkAd(t('Реклама за награду'), (liveAds ? t('Доход ×2 на 30 минут за просмотр ролика.') : t('Доход ×2 на 30 минут. Ролик имитируется таймером на 5 секунд.')));
    const adRow2 = mkAd(t('Реклама за алмазы'), t('Получить {n} алмаза за ролик. Не больше {m} в день.', { n: C.DIA_AD, m: C.DIA_AD_PER_DAY }));
    let adBusy = 0, adKind = '';
    function watch(kind) {
      if (adBusy || S.adCool > tn()) return;
      if (kind === 'dia' && S.adDay.key === G.dateKey(tn()) && S.adDay.n >= C.DIA_AD_PER_DAY) { toast(t('На сегодня ролики за алмазы закончились')); return; }
      adBusy = 5; adKind = kind; upd();
      const iv = setInterval(() => { if (adBusy > 1) { adBusy--; upd(); } }, 1000);
      rewarded().then((r) => {
        clearInterval(iv); adBusy = 0;
        if (r.ok) { const x = kind === 'dia' ? G.finishAdDiamonds(S, tn()) : G.finishAd(S, tn()); toast(msgOf(x)); sound.play(x.ok ? 'ok' : 'error'); } else toast(t('Реклама недоступна'));
        tick(true);
      });
    }
    adRow.querySelector('.buy').onclick = () => watch('income'); adRow2.querySelector('.buy').onclick = () => watch('dia');
    root.appendChild(sec(t('За алмазы'))); const l1 = el('div', 'list'); root.appendChild(l1); const rows = [];
    C.DIA_ITEMS.forEach((it) => {
      const r = el('div', 'row', '<div><h3>' + t(it.n) + '</h3><p>' + t(it.d) + '</p><p class="st"></p></div><button class="buy" type="button"></button>');
      r.querySelector('.buy').onclick = () => act(G.buyWithDiamonds(S, it.id, tn()), r);
      l1.appendChild(r); rows.push([it, r]);
    });
    root.appendChild(sec(t('Оформление офиса'))); const l2 = el('div', 'list'); root.appendChild(l2); const srows = [];
    const def = el('div', 'row', '<div><h3>' + t('Классика') + '</h3><p>' + t('Стандартные цвета') + '</p></div><button class="buy" type="button"></button>');
    def.querySelector('.buy').onclick = () => { S.skin = ''; applySkin(); upd(); }; l2.appendChild(def);
    C.SKINS.forEach((s) => {
      const r = el('div', 'row', '<div><h3>' + t(s.n) + '</h3><p>' + t('Другой акцентный цвет игры') + '</p></div><button class="buy" type="button"></button>');
      r.querySelector('.buy').onclick = () => { const x = G.buySkinWithDiamonds(S, s.id); toast(msgOf(x)); sound.play(x.ok ? 'buy' : 'error'); applySkin(); tick(true); };
      l2.appendChild(r); srows.push([s, r]);
    });
    if (hidePacks) root.appendChild(el('div', 'note', t('Покупка алмазов появится позже. Все алмазы пока можно получить бесплатно.')));
    else root.appendChild(sec(t('Пакеты алмазов (тест)')));
    const l3 = el('div', 'list'); if (!hidePacks) root.appendChild(l3);
    C.PACKS.forEach((p) => {
      if (hidePacks) return;
      const r = el('div', 'row', '<div><h3>' + icon('gem', 16) + ' ' + t('{n} алмазов', { n: p.dia }) + '</h3><p>' + t('Тестовая покупка: деньги не списываются') + '</p></div><button class="buy" type="button"><span class="price">' + p.price + '</span><small>' + t('тест') + '</small></button>');
      r.querySelector('.buy').onclick = () => confirmPack(p); l3.appendChild(r);
    });
    function confirmPack(p) {
      if (billing.mode === 'live' && !(cloud.signedIn && cloud.kind !== 'claude')) { toast(t('Для покупки войдите в аккаунт: Настройки → Облачное сохранение')); return; }
      const m = el('div', 'modal'), c = el('div', 'card', '<h2>' + t('Тестовая покупка') + '</h2><p>' + t('{n} алмазов за {p}. Это тест: деньги не списываются, оплата не подключена.', { n: p.dia, p: p.price }) + '</p>'), o = el('div', 'opts');
      const ok = el('button', 'buy ready', t('Подтвердить (тест)')), no = el('button', 'buy', t('Отмена')); ok.type = no.type = 'button';
      no.onclick = () => m.remove();
      ok.onclick = async () => {
        ok.disabled = no.disabled = true; const r = await billing.purchase(p.id); m.remove();
        if (!r.ok) { if (r.token) { try { const q = JSON.parse(storage.getItem('be_pending') || '[]'); q.push({ t: r.token, p: r.packId }); storage.setItem('be_pending', JSON.stringify(q.slice(-20))); } catch (e) { /* не критично */ } toast(t('Оплата прошла, но сервер пока не подтвердил. Деньги не пропадут: проверка повторится при следующем открытии.')); } else toast(t('Платёж не подтверждён')); sound.play('error'); return; }
        const x = G.grantPack(S, p.id, r.receipt); if (x.ok && r.finish) await r.finish(); toast(msgOf(x)); sound.play(x.ok ? 'ok' : 'error'); tick(true);
      };
      o.appendChild(ok); o.appendChild(no); c.appendChild(o); m.appendChild(c); $('modalHost').appendChild(m);
    }
    function upd() {
      const tt = tn(), cd = S.adCool > tt, left = G.dateKey(tt) === S.adDay.key ? Math.max(0, C.DIA_AD_PER_DAY - S.adDay.n) : C.DIA_AD_PER_DAY;
      bal.querySelector('.dbal').textContent = fmt(S.dia);
      adRow.querySelector('.ads').textContent = S.adUntil > tt ? t('Активно: ещё {n} мин', { n: Math.ceil((S.adUntil - tt) / 60000) }) : (cd ? t('Следующий ролик через {n} мин', { n: Math.ceil((S.adCool - tt) / 60000) }) : '');
      adRow2.querySelector('.ads').textContent = t('Сегодня осталось роликов: {n}', { n: left }) + (cd ? ' · ' + t('Следующий ролик через {n} мин', { n: Math.ceil((S.adCool - tt) / 60000) }) : '');
      [[adRow, 'income', cd], [adRow2, 'dia', cd || left <= 0]].forEach(([r, k, off]) => { const b = r.querySelector('.buy'); b.disabled = !!adBusy || off; b.className = 'buy' + (!b.disabled ? ' ready' : ''); b.innerHTML = adBusy && adKind === k ? t('Ролик: {n} с', { n: adBusy }) : t('Смотреть'); });
      rows.forEach(([it, r]) => {
        const b = r.querySelector('.buy'), st = r.querySelector('.st'); let txt = '', done = false;
        if (it.kind === 'boost' && S.boost > tt) { const m = Math.ceil((S.boost - tt) / 60000); txt = t('Осталось: {h} ч {m} мин', { h: Math.floor(m / 60), m: m % 60 }); }
        if (it.id === 'perm' && S.perm) { txt = t('Активно'); done = true; }
        if (it.id === 'auto' && S.auto) { txt = t('Активно'); done = true; }
        if (it.kind === 'offline' && S.offX) { txt = t('Активно'); done = true; }
        if (it.id === 'pass' && S.pass > tt) txt = t('Осталось дней: {n}', { n: Math.ceil((S.pass - tt) / 864e5) });
        st.textContent = txt; st.className = 'st ok';
        b.disabled = done || S.dia < it.cost; b.className = 'buy' + (!b.disabled ? ' ready' : '');
        b.innerHTML = done ? t('Куплено') : '<span class="price">' + icon('gem', 14) + ' ' + it.cost + '</span>';
      });
      def.querySelector('.buy').textContent = S.skin ? t('Выбрать') : t('Выбрано'); def.querySelector('.buy').disabled = !S.skin;
      srows.forEach(([s, r]) => { const b = r.querySelector('.buy'), own = S.skins[s.id]; b.disabled = S.skin === s.id || (!own && S.dia < s.dia); b.className = 'buy' + (!b.disabled ? ' ready' : '');
        b.innerHTML = S.skin === s.id ? t('Выбрано') : own ? t('Выбрать') : '<span class="price">' + icon('gem', 14) + ' ' + s.dia + '</span>'; });
    }
    views.shop = { root, upd };
  }

  /* ---- Настройки ---- */
  function buildSet() {
    const root = el('div');
    const p = el('div', 'panel', '<h2>' + t('Настройки') + '</h2>'); root.appendChild(p);
    const lg = el('div', 'panel langs', '<h2>' + t('Язык') + '</h2>'), lq = el('input'), ll = el('div', 'langlist'); let langSig = '';
    lq.type = 'search'; lq.placeholder = t('Поиск языка'); lq.setAttribute('aria-label', t('Поиск языка')); lq.autocomplete = 'off'; lq.className = 'langq';
    lg.appendChild(lq); lg.appendChild(ll); root.appendChild(lg);
    function changeLang(code) { const y = window.scrollY; S.lang = code; setLang(code); save(storage, S, now()); rebuild(); window.scrollTo(0, y); } // игра, карта и выбранное количество покупок не сбрасываются
    function renderLangs() {
      const key = S.lang + '|' + lq.value; if (key === langSig) return; langSig = key;
      const f = lq.value.trim().toLowerCase(); ll.innerHTML = '';
      LANG_LIST.filter((l) => !f || l.name.toLowerCase().includes(f) || l.code.toLowerCase().includes(f) || l.event.toLowerCase().includes(f)).forEach((l) => {
        const b = el('button', 'lang', ''); b.type = 'button'; b.lang = l.code; b.dataset.l = l.code; b.textContent = (S.lang === l.code ? '✓ ' : '') + l.name; b.setAttribute('aria-pressed', String(S.lang === l.code));
        b.onclick = () => changeLang(l.code); ll.appendChild(b);
      });
      if (!ll.children.length) ll.appendChild(el('p', 'note2', t('Язык не найден')));
    }
    lq.oninput = renderLangs;
    const cm = el('div', 'setrow', '<span>' + t('Без движения') + '</span>'), cb = el('button', 'ghost', ''); cb.type = 'button';
    cb.onclick = () => { S.calm = !S.calm; applySkin(); save(storage, S, now()); upd(); tick(true); }; cm.appendChild(cb); p.appendChild(cm);
    const pt = el('div', 'setrow', '<span>' + t('Тема «Полярная ночь»') + '</span>'), pb = el('button', 'ghost', ''); pb.type = 'button';
    pb.onclick = () => { if (!S.coll.theme) return; S.skin = S.skin === 'polar' ? '' : 'polar'; applySkin(); save(storage, S, now()); upd(); }; pt.appendChild(pb); p.appendChild(pt);
    const sd = el('div', 'setrow', '<span>' + t('Звук') + '</span>'), sb = el('button', 'ghost', ''); sb.type = 'button';
    sb.onclick = () => { S.sound = !S.sound; sound.setEnabled(S.sound); if (S.sound) sound.play('ok'); upd(); }; sd.appendChild(sb); p.appendChild(sd);
    const td = el('div', 'setrow', '<span>' + t('Обучение') + '</span>'), tb = el('button', 'ghost', t('Пройти заново')); tb.type = 'button';
    tb.onclick = () => { TUT.restart(S); renderTutorial(); setTab('biz'); }; td.appendChild(tb); p.appendChild(td);
    const rs = el('div', 'panel', '<h2>' + t('Сброс игры') + '</h2><p>' + t('Удалит весь прогресс без возможности вернуть. Язык, звук, алмазы и всё купленное сохранятся.') + '</p>'), rb = el('button', 'ghost', t('Сбросить прогресс')); rb.type = 'button'; rs.appendChild(rb); root.appendChild(rs);
    let armed = 0;
    rb.onclick = () => {
      if (!armed) { armed = 1; rb.textContent = t('Нажмите ещё раз для подтверждения'); setTimeout(() => { armed = 0; rb.textContent = t('Сбросить прогресс'); }, 4000); return; }
      S = G.resetAll(now(), S); save(storage, S, now()); applySkin(); armed = 0; rb.textContent = t('Сбросить прогресс'); toast(t('Прогресс сброшен')); renderTutorial(); tick(true);
    };
    /* ---- Облако ---- */
    const cl = el('div', 'panel', '<h2>' + t('Облачное сохранение') + '</h2>'); root.appendChild(cl);
    const clOut = el('div'), clIn = el('div'); cl.appendChild(clOut); cl.appendChild(clIn);
    const em = el('input'), pw = el('input'); em.type = 'email'; em.autocomplete = 'email'; em.placeholder = t('Почта'); pw.type = 'password'; pw.autocomplete = 'current-password'; pw.placeholder = t('Пароль (от 8 знаков)');
    [em, pw].forEach((x) => { x.style.cssText = 'width:100%;box-sizing:border-box;margin:4px 0;padding:10px;font:inherit'; });
    const bIn = el('button', 'ghost', t('Войти')), bUp = el('button', 'ghost', t('Создать аккаунт')); bIn.type = bUp.type = 'button';
    clOut.appendChild(el('p', '', t('Войдите, чтобы прогресс хранился в облаке и был доступен на другом устройстве. Облако не заменяет прогресс молча: при расхождении вы выбираете сами.')));
    clOut.appendChild(em); clOut.appendChild(pw); clOut.appendChild(bIn); clOut.appendChild(bUp);
    const who = el('p', ''), st = el('p', 'note2'), bPush = el('button', 'ghost', t('Сохранить в облако')), bPull = el('button', 'ghost', t('Загрузить из облака')), bOff = el('button', 'ghost', t('Выйти'));
    bPush.type = bPull.type = bOff.type = 'button'; [who, bPush, bPull, bOff].forEach((x) => clIn.appendChild(x)); st.style.cssText = 'margin:8px 0;padding:10px;border-radius:8px;background:#fff3cd;color:#5c4400;font-weight:600'; st.setAttribute('role', 'status'); cl.insertBefore(st, clOut);
    const summ = (X) => t('Капитал') + ': ' + fmt(X.cash) + ' · ' + t('Звание') + ': ' + t(C.RANKS[E.rankIndex(X)].n) + ' · ' + t('Алмазы') + ': ' + fmt(X.dia);
    const reasonMsg = (r) => ({ network: 'Нет связи с облаком', auth: 'Нужно войти заново', conflict: 'В облаке более новое сохранение', too_big: 'Сохранение слишком большое', server: 'Облако ответило с ошибкой' }[r.reason] || 'Облако недоступно');
    function applyCloud(X, rev) { S = X; setRev(rev); save(storage, S, now()); setLang(S.lang); applySkin(); cloudHold = false; rebuild(); toast(t('Прогресс загружен из облака')); }
    async function doPush() {
      const r = await cloud.push(encode(S), cloudRev);
      if (r.ok) { setRev(r.rev); cloudHold = false; cloudNote = t('Сохранено в облаке') + ' ' + new Date(now()).toLocaleTimeString(); return r; }
      if (r.reason === 'conflict') { cloudHold = true; await compare(); } else cloudNote = t(reasonMsg(r));
      return r;
    }
    // Расхождение: показываем оба прогресса, решает игрок
    async function compare() {
      const g = await cloud.pull(); if (!g.ok) { cloudNote = t(reasonMsg(g)); return; }
      if (g.empty) { setRev(0); const r = await cloud.push(encode(S), 0); if (r.ok) { setRev(r.rev); cloudHold = false; cloudNote = t('Сохранено в облаке'); } return; }
      const im = importCode(g.data, now()); if (!im.ok) { cloudNote = t('Облачное сохранение повреждено'); return; }
      await new Promise((done) => {
        const m = el('div', 'modal'), c = el('div', 'card', '<h2>' + t('Какой прогресс оставить?') + '</h2><p><b>' + t('В облаке') + ':</b> ' + summ(im.S) + '</p><p><b>' + t('На этом устройстве') + ':</b> ' + summ(S) + '</p>'), o = el('div', 'opts');
        const a = el('button', 'buy', t('Взять из облака')), b = el('button', 'buy', t('Оставить здесь (заменит облако)')), x = el('button', 'buy', t('Решить позже')); a.type = b.type = x.type = 'button';
        a.onclick = () => { m.remove(); applyCloud(im.S, g.rev); done(); };
        b.onclick = async () => { m.remove(); setRev(g.rev); const r = await cloud.push(encode(S), g.rev); if (r.ok) { setRev(r.rev); cloudHold = false; cloudNote = t('Сохранено в облаке'); } else cloudNote = t(reasonMsg(r)); done(); };
        x.onclick = () => { m.remove(); done(); };
        o.appendChild(a); o.appendChild(b); o.appendChild(x); c.appendChild(o); m.appendChild(c); $('modalHost').appendChild(m);
      });
    }
    async function guard(fn) { if (cloudBusy) return; cloudBusy = true; cloudNote = t('Подождите…'); upd(); try { cloudNote = ''; await fn(); } catch (e) { cloudNote = t('Облако недоступно') + ' (' + String((e && e.message) || e).slice(0, 80) + ')'; } finally { cloudBusy = false; upd(); } }
    async function afterLogin() { cloudHold = true; await compare(); }
    bIn.onclick = () => guard(async () => { const r = await cloud.signIn(em.value.trim(), pw.value); pw.value = ''; if (!r.ok) { cloudNote = r.reason === 'network' ? t('Нет связи с облаком') : t('Не удалось войти: проверьте почту и пароль') + (r.text ? ' (' + r.text + ')' : ''); return; } cloudNote = ''; await afterLogin(); });
    bUp.onclick = () => guard(async () => {
      if (pw.value.length < 8) { cloudNote = t('Пароль должен быть не короче 8 знаков'); return; }
      const r = await cloud.signUp(em.value.trim(), pw.value); const p = pw.value; pw.value = '';
      if (!r.ok) { cloudNote = r.reason === 'network' ? t('Нет связи с облаком') : t('Не удалось создать аккаунт: {e}', { e: r.text || '' }); return; }
      if (!r.signedIn) { cloudNote = t('Аккаунт создан. Подтвердите почту по письму и войдите.'); return; }
      void p; cloudNote = ''; await afterLogin();
    });
    bPush.onclick = () => guard(async () => { if (cloudHold) { await compare(); return; } await doPush(); });
    bPull.onclick = () => guard(async () => { await compare(); });
    bOff.onclick = () => { if (cloud.kind === 'claude') return; cloud.signOut(); setRev(0); cloudNote = ''; upd(); };
    // Внутри claude.ai внешние серверы недоступны: используем встроенную базу страницы (если она есть), иначе Supabase
    (async () => {
      try {
        const cl0 = window.claude && window.claude.use; if (!cl0) return;
        const [dbx, usr] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!dbx || !usr) return;
        const id = await usr.id(); if (!id) return;
        cloud = createClaudeCloud(dbx, id); cloudHold = true; setRev(0); cloudNote = t('Облако через ваш аккаунт Claude: войти не нужно.'); upd();
      } catch (e) { /* остаётся Supabase */ }
    })();
    setInterval(() => { if (cloud.signedIn && !cloudBusy && !cloudHold && cloudRev > 0) guard(doPush); }, C.CLOUD_AUTO_MS);
    const bk = el('div', 'panel', '<h2>' + t('Резервная копия') + '</h2><p>' + t('Код сохранения можно скопировать и хранить у себя. Загрузка кода заменит текущий прогресс.') + '</p>');
    const ta = el('textarea'); ta.rows = 3; ta.setAttribute('aria-label', t('Код сохранения')); ta.style.cssText = 'width:100%;font:12px monospace;margin:8px 0;box-sizing:border-box';
    const bx = el('button', 'ghost', t('Показать код')), bi = el('button', 'ghost', t('Загрузить из кода')); bx.type = bi.type = 'button';
    bx.onclick = () => { ta.value = exportCode(S); ta.select(); try { navigator.clipboard && navigator.clipboard.writeText(ta.value).catch(() => {}); } catch (e) { /* не критично */ } toast(t('Код показан и скопирован')); };
    bi.onclick = () => { const r = importCode(ta.value, now()); if (!r.ok) { toast(t('Код не подходит или повреждён')); sound.play('error'); return; } S = r.S; save(storage, S, now()); setLang(S.lang); applySkin(); rebuild(); toast(t('Прогресс загружен')); };
    bk.appendChild(ta); bk.appendChild(bx); bk.appendChild(bi); root.appendChild(bk);
    root.appendChild(el('p', 'note2', t('Версия') + ' ' + VERSION));
    function upd() {
      renderLangs(); cb.textContent = S.calm ? t('Включено') : t('Выключено'); pt.hidden = !S.coll.theme; pb.textContent = S.skin === 'polar' ? t('Включена') : t('Включить');
      sb.textContent = S.sound ? t('Включён') : t('Выключен');
      clOut.hidden = cloud.signedIn; clIn.hidden = !cloud.signedIn; who.textContent = t('Аккаунт') + ': ' + cloud.email; bOff.hidden = cloud.kind === 'claude'; st.hidden = !(cloudNote || (cloudHold && cloud.signedIn)); st.textContent = cloudNote + (cloudHold && cloud.signedIn ? ' ' + t('Автосохранение на паузе: выберите прогресс кнопкой «Загрузить из облака».') : '');
      [bIn, bUp, bPush, bPull].forEach((x) => { x.disabled = cloudBusy; });
    }
    views.set = { root, upd };
  }

  /* ---- Обучение ---- */
  function renderTutorial() {
    const box = $('tut'), step = TUT.currentStep(S);
    if (!step) { box.hidden = true; return; }
    box.hidden = false; box.innerHTML = '';
    box.appendChild(el('span', 'tt', t(step.text)));
    const b = el('button', 'tskip', t('Пропустить')); b.type = 'button';
    b.onclick = () => { TUT.skip(S); renderTutorial(); }; box.appendChild(b);
  }

  /* ---- Каркас: подписи вне вкладок и сборка всех вкладок (вызывается при смене языка) ---- */
  function applyStatic() {
    document.documentElement.lang = S.lang; document.title = t('Бизнес-империя');
    $('lblCash').textContent = t('Капитал'); $('lblRank').firstChild.textContent = t('Звание') + ': '; $('lblPerSec').textContent = t('/ сек'); $('lblMult').textContent = t('множитель');
    $('ticker').setAttribute('aria-label', t('Новости'));
    $('workLbl').textContent = t('Работать'); $('gear').setAttribute('aria-label', t('Настройки')); tabs.setAttribute('aria-label', t('Разделы игры'));
  }
  function rebuild() {
    applyStatic(); tabs.innerHTML = ''; views = {};
    TABS.forEach(([id, name]) => {
      const b = el('button', '', icon(TAB_ICON[id], 22) + '<span>' + t(name) + '</span>'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.id = id; b.onclick = () => { sound.play('click'); setTab(id); }; tabs.appendChild(b);
    });
    NU.reset(); buildBiz(); buildFin(); buildUp(); buildCity(); buildGoal(); buildIpo(); buildShop(); buildSet(); views.north = NU.view();
    setTab(tab); renderTutorial(); tick(true);
  }
  $('gear').innerHTML = icon('gear', 22); $('diaIc').innerHTML = icon('gem', 14);
  $('gear').onclick = () => { sound.play('click'); setTab(tab === 'set' ? 'biz' : 'set'); };

  /* ---- Игровой цикл: часы монотонные (performance.now), поэтому смена времени на устройстве не ускоряет игру ---- */
  let lastMono = performance.now(), acc = 0, lastHist = tn();
  function tick(force) {
    const m = performance.now(), dt = Math.min((m - lastMono) / 1000, 5); lastMono = m;
    const tt = tn();
    if (!force) G.tick(S, dt, tt, auto);
    $('cash').textContent = fmt(S.cash); $('ips').textContent = fmt(E.ips(S, tt), 1); $('mult').textContent = fmtMult(E.gmult(S, tt)); $('clickv').textContent = '+' + fmt(E.clickValue(S, tt), 1);
    acc += dt;
    if (force || acc >= 0.25) {
      acc = 0;
      G.checkAchievements(S).forEach((a) => { toast(t('Достижение: {n} (+2% к доходу, +{d} алм.)', { n: t(a.n), d: C.DIA_ACH })); sound.play('ok'); });
      G.checkRank(S, tt).forEach((x) => { sound.play('rank'); setTimeout(() => toast(t('Новое звание: {r}! +{n} и +{d} алм.', { r: t(x.rank.n), n: fmt(x.reward), d: C.DIA_RANK }) + (x.rank.unlock ? ' · ' + t('Открыто:') + ' ' + t(x.rank.unlock) : '')), 300); });
      G.refreshTasks(S, tt);
      if (tt - lastHist >= C.HISTORY_STEP_SEC * 1000) { lastHist = tt; G.sampleHistory(S, tt); }
      $('rank').textContent = t(C.RANKS[E.rankIndex(S)].n); $('dia').textContent = fmt(S.dia);
      if (TUT.advance(S, { tab })) renderTutorial();
      if (views[tab] && views[tab].upd) views[tab].upd();
      [].forEach.call(tabs.children, (b) => { const v = views[b.dataset.id]; b.classList.toggle('dot', !!(v && v.dot && v.dot())); });
    }
  }
  $('work').addEventListener('click', function (e) {
    const v = G.work(S, tn()); const r = this.getBoundingClientRect(); sound.play('click'); flash($('cash'));
    floatText(e.clientX || r.left + r.width / 2, (e.clientY || r.top) - 10, '+' + fmt(v, 1)); tick(true);
  });

  /* ---- Случайные «крупные клиенты» ---- */
  (function schedule() {
    setTimeout(() => {
      if (document.hidden) { schedule(); return; }
      const b = el('button', 'gold-cust', t('Крупный клиент!')); b.type = 'button';
      b.style.left = Math.round(16 + Math.random() * Math.max(10, innerWidth - 190)) + 'px'; b.style.top = Math.round(150 + Math.random() * Math.max(10, innerHeight - 300)) + 'px';
      const tm = setTimeout(() => b.remove(), 12000);
      b.onclick = () => { clearTimeout(tm); const bonus = G.crowdBonus(S, tn()); toast(t('Сделка закрыта: +') + fmt(bonus)); sound.play('ok'); b.remove(); tick(true); };
      document.body.appendChild(b); schedule();
    }, 45000 + Math.random() * 45000);
  })();

  /* ---- События рынка ---- */
  let evOpen = 0, lastEv = '';
  function showEvent(e) {
    if (evOpen || document.hidden || !e) return; evOpen = 1; lastEv = e.id; setTicker(null);
    const m = el('div', 'modal'), c = el('div', 'card', '<h2>' + t(e.n) + '</h2><p>' + t(e.d) + '</p>'), o = el('div', 'opts');
    let timer;
    const pick = (opt) => { clearTimeout(timer); m.remove(); evOpen = 0; toast(t(G.applyEvent(S, opt, tn()).msg)); tick(true); };
    [e.a, e.b].forEach((opt) => { const b = el('button', 'buy', t(opt.label)); b.type = 'button'; b.onclick = () => pick(opt); o.appendChild(b); });
    c.appendChild(o); m.appendChild(c); $('modalHost').appendChild(m); timer = setTimeout(() => pick(e.b), 40000);
  }
  // За 25 секунд до события в ленте появляется намёк («Слухи: ...»), потом открывается окно выбора.
  (function sched() {
    setTimeout(() => {
      const e = !document.hidden && !evOpen && E.totalOwned(S) >= 3 ? N.pickEvent(S, Math.random, lastEv) : null;
      if (e) { setTicker({ text: 'Слухи: {x}', vars: { x: e.hint }, hot: true }); setTimeout(() => showEvent(e), 25000); }
      sched();
    }, 70000 + Math.random() * 60000);
  })();

  /* ---- Лента новостей ---- */
  let hot = null, tIdx = 0, tAt = 0;
  function renderTicker(h) {
    const v = Object.assign({}, h.vars); for (const k of (h.fmt || [])) v[k] = fmt(v[k]);
    const n = $('ticker'); n.textContent = t(h.text, v); n.classList.toggle('hot', !!h.hot);
  }
  function setTicker(h) { hot = h; if (h) renderTicker(h); else tAt = 0; }
  function newsTick() {
    if (hot) return;
    const list = N.headlines(S, tn()); tIdx = (tIdx + 1) % Math.max(1, list.length); renderTicker(list[tIdx] || list[0]);
  }
  setInterval(newsTick, 8000); setTimeout(newsTick, 800);

  // Переход к строке из отчёта управляющего: ничего не покупает, только открывает нужную вкладку и подсвечивает строку
  function focusRow(key) {
    const k = String(key || ''), kind = k.split(':')[0];
    if (kind === 'v' || kind === 'pr') setTab('biz'); else if (kind === 'u') setTab('up'); else { setTab('city'); const cid = kind === 'c' ? k.split(':')[1] : kind === 'b' ? k.split(':')[1] : ''; if (cid && views.city.select) views.city.select(cid); }
    setTimeout(() => { const r = document.querySelector('[data-row="' + k.replace(/"/g, '') + '"]'); if (r) { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); flash(r); } }, 60);
  }
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden)); // скрытый экран не анимируется

  /* ---- Запуск ---- */
  const off = G.applyOffline(S, now());
  applySkin();
  const h = (location.hash || '').slice(1);
  tab = ['biz', 'fin', 'up', 'city', 'goal', 'ipo', 'shop', 'set', 'north'].includes(h) ? h : 'biz';
  rebuild();
  if (loaded.source === 'backup') setTimeout(() => toast(t('Основное сохранение повреждено: восстановлено из резервной копии')), 400);
  if (off.rollback) setTimeout(() => toast(t('Часы устройства отстают от последней игры: офлайн-награда не начислена')), 900);
  else if (off.amount > 0) setTimeout(() => toast(t('Пока вас не было: +') + fmt(off.amount)), 600);
  save(storage, S, now());
  setInterval(() => tick(false), 100);
  setInterval(() => save(storage, S, now()), 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(storage, S, now()); else lastMono = performance.now(); });
  window.addEventListener('pagehide', () => save(storage, S, now()));
  return { getState: () => S };
}
