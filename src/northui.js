// Экраны «Северного сияния»: панорама на вкладке «Бизнесы», экран события, торговые связи, отчёт управляющего, коллекция.
// Логика — в north.js, game.js и report.js; здесь только отрисовка и обработка нажатий. Окна поверх обучения не открываются.
import * as C from './config.js';
import * as E from './economy.js';
import * as G from './game.js';
import * as NL from './north.js';
import * as R from './report.js';
import { fmt, fmtDur } from './format.js';
import { t, getLang } from './i18n.js';
import { portSVG, flakeCount } from './portscene.js';

const DNAME = ['Ярмарка', 'Верфь', 'Маяк'];
const DECOR_NAME = { flag: 'Флаг на верфи', garland: 'Гирлянды', fountain: 'Ледяной фонтан', airship: 'Полярный дирижабль' };
const GLYPH = [ // пиктограммы районов дополняют цвет: шатёр, якорь, маяк
  '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M2 17 10 4l8 13zM10 4v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 3v14M5 9h10M3 12c1 4 4 5 7 5s6-1 7-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="4" r="1.6" fill="currentColor"/></svg>',
  '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M7 17 8.5 7h3L13 17zM8 7h4l-2-4zM3 6l4 1M17 6l-4 1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
];
export const dName = (i) => t(DNAME[i]);
export const contractName = (id) => ({ piers: t('Три причала'), ice: t('Ледовый коридор'), watch: t('Ночной дозор'), dock: t('Сухой док'), fair: t('Открытие ярмарки'), mile: t('Последняя миля'), exped: t('Экспедитор') }[id] || id);
export const contractText = (id) => ({
  piers: t('Доставить по грузу в три разных района'), ice: t('Два раза подряд выбрать рекомендованный маршрут'), watch: t('Довезти два груза на маяк'),
  dock: t('Доставить на верфь, затем в любой другой район'), fair: t('Доставка на ярмарку и 10 ручных нажатий «Работать»'), mile: t('Закрыть ближайший рубеж в любом районе'), exped: t('Сделать три доставки в любом порядке'),
}[id] || '');
export const decorName = (id) => t(DECOR_NAME[id]);
export const eventName = () => { const l = C.LANGS.find((x) => x.code === getLang()); return l ? l.event : 'Northern Lights'; };

// x: { S, tn, now, el, toast, sound, persist, tick, setTab, rewarded, ads, focusRow, applySkin, calm }
export function createNorthUI(x) {
  const { el } = x, S = () => x.S();
  let stamp = -Infinity, adBusy = false, saveFail = false, animTimer = 0, replay = false; const hosts = [];
  const dur = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return fmtDur(Math.floor(m / 60), m % 60); };
  const adSupported = () => (x.ads.mode === 'admob' && (!x.ads.testing || C.NORTH.qaAds)) || (x.ads.mode === 'test' && C.NORTH.qaAds);
  const visible = () => { const s = S(), time = x.tn(); return !!s.north ? NL.inSeason(s.north, time) : NL.canStart(time); };
  const blockText = (code, w, time) => ({
    none: t('Начните экспедицию'), ended: t('Экспедиция завершена'), done: t('Порт полностью восстановлен'), full: t('Район восстановлен'),
    time: t('Новые сутки по игровому времени ещё не наступили'),
    trips: t('Рейсы закончились. Новые через {t}', { t: dur(NL.dayEnd(w) - time) }),
  }[code] || '');

  /* ---- панорама (пересобирается только при изменении картинки, чтобы анимации не перезапускались) ---- */
  function scene(host) {
    if (!hosts.includes(host)) hosts.push(host);
    const s = S(), w = s.north, pts = w ? w.port : [0, 0, 0];
    const decor = {}; for (const d of C.NORTH_DECOR) decor[d.id] = NL.decorOn(s, d.id);
    const flakes = s.calm ? 0 : flakeCount();
    const sig = JSON.stringify([pts, decor, flakes, getLang(), replay]);
    if (host._sig === sig) return; host._sig = sig;
    const label = t('Порт: {a} {x}/40, {b} {y}/40, {c} {z}/40', { a: dName(0), x: pts[0], b: dName(1), y: pts[1], c: dName(2), z: pts[2] });
    host.innerHTML = portSVG({ pts, decor, flakes, label });
  }
  function playFinal(host) { // выход ледокола при 120 очках: 4 секунды, можно пропустить; повтор без награды
    const svg = host.querySelector('svg'); if (!svg) return;
    svg.classList.remove('go'); void svg.getBoundingClientRect(); if (x.S().calm) return; svg.classList.add('go');
    clearTimeout(animTimer); animTimer = setTimeout(() => svg.classList.remove('go'), 4100);
  }
  function skipFinal(host) { clearTimeout(animTimer); const svg = host.querySelector('svg'); if (svg) svg.classList.remove('go'); }

  /* ---- действия ---- */
  function save() { saveFail = !x.persist(); return !saveFail; }
  function doSend(i) {
    if (typeof performance !== 'undefined' && performance.now() - stamp < 450) return; // двойное касание = один рейс
    stamp = typeof performance !== 'undefined' ? performance.now() : 0;
    const time = x.tn(), s = S(), w = s.north, code = NL.blocked(s, time, i);
    if (code) { x.toast(blockText(code, w, time)); x.sound.play('error'); return; }
    const r = NL.send(s, time, i);              // списание и начисление — одной операцией
    if (!r) return;
    save();                                      // сразу сохраняем, потом эффекты
    x.sound.play('ok');
    let m = '+' + r.n + ' · ' + dName(i) + (r.dia ? '   +' + r.dia + ' ♦' : '');
    x.toast(m);
    if (r.card) setTimeout(() => x.toast(t('Открытка «{n}» получена: Цели → Коллекция', { n: dName(i) })), 1200);
    if (r.contract) setTimeout(() => x.toast(t('Контракт выполнен: {n} · жетонов +{k}', { n: contractName(r.contract.id), k: r.contract.tokens })), 2300);
    x.tick(true);
    if (r.fin) { setTimeout(() => x.toast(t('Порт восстановлен! +3% к доходу навсегда и знак «Хозяин Севера»')), 1500); replay = false; hosts.forEach((h) => { h._sig = ''; scene(h); playFinal(h); }); }
  }
  async function watchAd() {
    const s = S(), time = x.tn(), w = s.north;
    if (adBusy || !w || !adSupported() || !NL.adAvailable(s, time) || s.adCool > time) return;
    const grant = NL.adGrantId(s), day = w.d; adBusy = true; x.tick(true);
    let ok = false;
    try { const r = await x.rewarded(true); ok = !!(r && r.ok && (!r.test || C.NORTH.qaAds)); } catch (e) { ok = false; } finally { adBusy = false; }
    if (ok && S() === s && NL.grantAd(s, x.tn(), grant, day)) { save(); x.sound.play('ok'); x.toast(t('+1 рейс')); } else x.toast(t('Рейс не начислен'));
    x.tick(true);
  }

  /* ---- карточка контракта ---- */
  function contractCard(id, mode, w) { // mode: 'offer' | 'active'
    const c = w.ct, def = C.NORTH_CONTRACTS.find((k) => k.id === id), [have, need] = NL.contractNeed(id, c.pr);
    const r = el('div', 'ncon' + (mode === 'active' ? ' act' : ''), '<div><h3>' + contractName(id) + '</h3><p>' + contractText(id) + '</p><p class="nt">' + t('Жетоны оформления: +{k}', { k: def.tokens }) + (mode === 'active' ? ' · ' + t('Выполнено: {a} из {b}', { a: Math.floor(have), b: need }) : '') + '</p></div>');
    return r;
  }

  function routeButton(i, w, time, compact) {
    const s = S(), code = NL.blocked(s, time, i), rec = i === NL.recommended(w), gain = NL.reward(w, i);
    const b = el('button', 'nroute' + (rec ? ' rec' : '') + (code ? ' off' : ''), '<span class="ni">' + GLYPH[i] + '</span><span class="nn">' + (rec ? '★ ' : '') + dName(i) + '</span><span class="np">' + w.port[i] + '/40</span><span class="ng">' + (code === 'full' ? '✓' : '+' + gain) + '</span>');
    b.type = 'button'; b.disabled = !!code && code !== 'trips' ? true : false;
    b.setAttribute('aria-disabled', code ? 'true' : 'false');
    if (code === 'trips') b.disabled = false; // нажатие объясняет причину
    b.title = code ? blockText(code, w, time) : t('Отправить груз: +{n} очков', { n: gain });
    b.setAttribute('aria-label', dName(i) + ', ' + w.port[i] + '/40, ' + (code ? blockText(code, w, time) : t('Отправить груз: +{n} очков', { n: gain })));
    b.onclick = () => doSend(i);
    if (!compact) { const why = code ? blockText(code, w, time) : (rec ? t('Рекомендованный маршрут: +{n}', { n: gain }) : t('Обычный маршрут: +{n}', { n: gain })); b.appendChild(el('span', 'nw', why)); }
    return b;
  }

  /* ---- компактная панель на вкладке «Бизнесы» ---- */
  function hero() {
    const root = el('section', 'npanel'); root.hidden = true;
    const sc = el('div', 'nscene'); root.appendChild(sc);
    const body = el('div', 'nbody'); root.appendChild(body);
    let bodySig = '';
    function upd() {
      const s = S(), w = s.north, time = x.tn(), vis = visible();
      root.hidden = !vis; if (!vis) return;
      scene(sc);
      const act = !!w && NL.active(w, time);
      if (act) NL.sync(s, time);
      const sig = JSON.stringify([w, act, getLang(), Math.floor(time / 60000), s.calm, adSupported()]);
      if (sig === bodySig) return; bodySig = sig;
      const tot = w ? NL.totalPoints(w) : 0;
      body.innerHTML = '';
      body.appendChild(el('small', 'nk', t('ЗИМНЯЯ ЭКСПЕДИЦИЯ') + ' · ' + tot + '/120'));
      body.appendChild(el('h2', '', eventName()));
      const first = !w || w.seq === 0;
      body.appendChild(el('p', 'nline', first ? t('Шторм отрезал порт. Ярмарка ждёт продукты, верфь — материалы, а маяк погас. Куда отправим первый груз?') : (act ? t('Рейсов сегодня: {n}', { n: NL.left(w) }) + ' · ' + t('Новые через {t}', { t: dur(NL.dayEnd(w) - time) }) : t('Экспедиция завершена. Все полученные награды сохранены.'))));
      if (!w) { const b = el('button', 'ncta', t('Начать экспедицию')); b.type = 'button'; b.onclick = () => { const r = NL.start(S(), x.tn()); x.toast(t(r.msg)); if (r.ok) { save(); x.tick(true); } }; body.appendChild(b); }
      else if (act) {
        const row = el('div', 'nroutes');
        [0, 1, 2].forEach((i) => row.appendChild(routeButton(i, w, time, true)));
        body.appendChild(row);
      }
      const open = el('button', 'nopen', t('Открыть порт') + ' ›'); open.type = 'button'; open.onclick = () => x.setTab('north'); body.appendChild(open);
    }
    return { root, upd };
  }

  /* ---- экран события ---- */
  function view() {
    const root = el('div', 'north');
    const back = el('button', 'nback', '‹ ' + t('Бизнесы')); back.type = 'button'; back.onclick = () => x.setTab('biz'); root.appendChild(back);
    const top = el('section', 'npanel'); root.appendChild(top);
    const sc = el('div', 'nscene'); top.appendChild(sc);
    const head = el('div', 'nbody'); top.appendChild(head);
    const dyn = el('div'); root.appendChild(dyn);
    let sig = '';
    function upd() {
      const s = S(), w = s.north, time = x.tn(), act = !!w && NL.active(w, time);
      if (w && NL.inSeason(w, time)) NL.sync(s, time);
      scene(sc);
      const key = JSON.stringify([w, act, getLang(), Math.floor(time / 60000), adBusy, saveFail, s.calm, s.skin, s.adCool > time, adSupported(), replay]);
      if (key === sig) return; sig = key;
      const tot = w ? NL.totalPoints(w) : 0;
      head.innerHTML = '';
      head.appendChild(el('small', 'nk', t('ЗИМНЯЯ ЭКСПЕДИЦИЯ') + ' · ' + tot + '/120'));
      head.appendChild(el('h2', '', eventName()));
      const pr = el('progress'); pr.max = 120; pr.value = tot; pr.setAttribute('aria-label', tot + '/120'); head.appendChild(pr);
      if (w && NL.finished(w)) {
        const rp = el('button', 'nghost', t('Повторить показ (без награды)')); rp.type = 'button'; rp.onclick = () => { replay = !replay; sc._sig = ''; scene(sc); playFinal(sc); replay = false; }; head.appendChild(rp);
        const sk = el('button', 'nghost', t('Пропустить анимацию')); sk.type = 'button'; sk.onclick = () => skipFinal(sc); head.appendChild(sk);
      }
      dyn.innerHTML = '';
      if (saveFail) { const b = el('button', 'nretry', t('Не удалось сохранить. Повторить сохранение')); b.type = 'button'; b.onclick = () => { const ok = save(); x.toast(ok ? t('Сохранено') : t('Не удалось сохранить игру')); }; dyn.appendChild(b); dyn.appendChild(el('p', 'note2', t('Резервная копия: Настройки → Код сохранения'))); }
      const p = (txt, c) => { const e = el('p', c || 'ntext', txt); dyn.appendChild(e); return e; };
      p(t('Восстановите три района. Каждые 10 очков района дают 1 алмаз. Финал даёт ещё 6 алмазов, знак «Хозяин Севера» и постоянный множитель дохода ×1.03. Все награды бесплатны.'));
      if (!w) {
        p(t('Экспедиция длится 21 день с момента нажатия кнопки. Каждый день 3 рейса сразу, ещё 2 за игру и 1 за добровольный ролик. Маршрут со звездой даёт 3 очка, обычный — 2. Неиспользованные рейсы не копятся.'));
        if (NL.canStart(time)) { const b = el('button', 'ncta', t('Начать экспедицию')); b.type = 'button'; b.onclick = () => { const r = NL.start(S(), x.tn()); x.toast(t(r.msg)); if (r.ok) { save(); x.tick(true); } }; dyn.appendChild(b); }
        else p(t('Событие сейчас недоступно'), 'note2');
        return;
      }
      if (w.seq === 0 && act) p(t('Шторм отрезал порт. Ярмарка ждёт продукты, верфь — материалы, а маяк погас. Куда отправим первый груз?'), 'nline');
      if (!act && !NL.finished(w)) p(t('Экспедиция завершена. Все полученные награды сохранены.'));
      if (NL.finished(w)) p(t('Порт восстановлен! Бонус +3% действует и после IPO.'));
      if (act) {
        p(t('Сутки {d} из {n}', { d: w.d + 1, n: C.NORTH.days }) + ' · ' + t('Новые рейсы через {t}', { t: dur(NL.dayEnd(w) - time) }) + ' · ' + t('Рейсов сегодня: {n}', { n: NL.left(w) }), 'nline');
        const row = el('div', 'nroutes big'); [0, 1, 2].forEach((i) => row.appendChild(routeButton(i, w, time, false))); dyn.appendChild(row);
        const tp = el('div', 'ntasks');
        const line = (done, txt) => tp.appendChild(el('p', 'ntask' + (done ? ' ok' : ''), (done ? '✓ ' : '+1 · ') + txt));
        line(w.clicks >= C.NORTH.clicksForTrip, t('Работать') + ' ' + Math.min(w.clicks, 10) + '/10');
        line(w.deal || w.clicks >= C.NORTH.actionsForTrip, t('Купить бизнес, нанять менеджера или сотрудника либо работать') + ' ' + (w.deal ? '1/1' : w.clicks + '/25'));
        dyn.appendChild(tp);
        if (adSupported()) {
          if (w.ad) p(t('Сегодня получено 1/1'), 'ntask ok');
          else { const cool = Math.ceil(Math.max(0, s.adCool - time) / 1000); const b = el('button', 'nad', (cool ? cool + 's · ' : '') + t('Смотреть рекламу · +1 рейс')); b.type = 'button'; b.disabled = adBusy || cool > 0; b.onclick = watchAd; dyn.appendChild(b); p(t('Реклама по желанию: один ролик в сутки, без обязательных просмотров. Сегодня получено 0/1'), 'note2'); }
        }
      }
      /* диспетчерская */
      dyn.appendChild(el('h2', 'sec', t('Диспетчерская')));
      if (NL.finished(w)) p(t('Порт восстановлен: контракты закрыты. Жетоны можно добрать заданием дня.'), 'note2');
      else if (!NL.dispatchOpen(w)) p(t('Диспетчерская откроется после трёх рейсов: {n}/3', { n: Math.min(3, w.seq) }), 'note2');
      else if (act) {
        const c = w.ct;
        if (c.pick) {
          dyn.appendChild(contractCard(c.pick, 'active', w));
          if (c.stuck) { p(t('Цель стала недостижимой: район закрыт. Можно бесплатно заменить на «Экспедитор», доставки сохранятся (до двух).'), 'nwarn'); const b = el('button', 'ncta', t('Заменить на «Экспедитор»')); b.type = 'button'; b.onclick = () => { const r = NL.rescue(S(), x.tn()); x.toast(t(r.msg)); if (r.ok) { save(); x.tick(true); } }; dyn.appendChild(b); }
        }
        const canPick = c.ds !== w.d && (!c.pick || c.ps !== w.d || c.stuck);
        if (c.ds === w.d) p(t('Награда за эту смену получена. Новые контракты откроются со следующей смены.'), 'note2');
        else if (canPick && c.offer.length) {
          p(c.pick ? t('Можно бесплатно заменить контракт на новой смене. Выберите один из двух:') : t('Выберите один из двух контрактов:'), 'ntext');
          c.offer.forEach((id) => { const card = contractCard(id, 'offer', w); const b = el('button', 'ncta sm', t('Принять')); b.type = 'button'; b.setAttribute('aria-label', t('Принять') + ': ' + contractName(id)); if (c.pick === id) b.disabled = true; b.onclick = () => { const r = NL.pickContract(S(), x.tn(), id); x.toast(t(r.msg)); if (r.ok) { save(); x.tick(true); } }; card.appendChild(b); dyn.appendChild(card); });
        } else if (c.pick && !c.stuck) p(t('Контракт на эту смену выбран. Заменить его можно со следующей смены.'), 'note2');
      }
      /* жетоны, украшения */
      const tok = w.ct.tok;
      dyn.appendChild(el('h2', 'sec', t('Жетоны оформления') + ': ' + tok));
      p(t('Жетоны не тратятся: это пороги наград. На главный приз они не влияют.'), 'note2');
      C.NORTH_DECOR.forEach((d) => {
        const got = !!s.coll.decor[d.id], on = NL.decorOn(s, d.id);
        const r = el('div', 'nrow' + (got ? ' got' : ''), '<div><h3>' + decorName(d.id) + '</h3><p>' + (got ? (on ? t('Включено') : t('Выключено')) : t('Откроется за {n} жетонов', { n: d.at })) + '</p></div>');
        const b = el('button', 'nghost', got ? (on ? t('Выключить') : t('Включить')) : t('Закрыто')); b.type = 'button'; b.disabled = !got; b.onclick = () => { NL.toggleDecor(S(), d.id); save(); x.tick(true); }; r.appendChild(b); dyn.appendChild(r);
      });
      if (NL.finished(w)) {
        if (NL.canClaimDayToken(s, time)) { const b = el('button', 'ncta', t('Забрать жетон дня')); b.type = 'button'; b.onclick = () => { const r = NL.claimDayToken(S(), x.tn()); x.toast(t(r.msg)); if (r.ok) { save(); x.tick(true); } }; dyn.appendChild(b); }
        else p(t('Жетон дня получен или лимит собран. Новый жетон — завтра, до конца 21 дня.'), 'note2');
        if (s.coll.theme) { const b = el('button', 'ncta', s.skin === 'polar' ? t('Вернуть прежнюю тему') : t('Включить тему «Полярная ночь»')); b.type = 'button'; b.onclick = () => { S().skin = S().skin === 'polar' ? '' : 'polar'; x.applySkin(); save(); x.tick(true); }; dyn.appendChild(b); }
      }
      p(t('Открыток собрано: {n} из 3. Они хранятся в Цели → Коллекция.', { n: Object.keys(s.coll.cards).length }), 'note2');
    }
    return { root, upd };
  }

  /* ---- торговые связи (Города → Маршруты) ---- */
  function routes() {
    const root = el('div', 'panel nroutespanel');
    let sig = '';
    function upd() {
      const s = S(), time = x.tn(), wait = G.routeWait(s, time);
      const key = JSON.stringify([s.route, s.cities, s.owned, s.mgr, Math.ceil(wait / 60000), getLang(), E.ips(s, time) > 0]);
      if (key === sig) return; sig = key;
      root.innerHTML = '<h2>' + t('Маршруты') + '</h2><p>' + t('Торговая связь между открытыми городами даёт +3% к чистому доходу бизнесов одной отрасли. Нужен хотя бы один такой бизнес с менеджером. Активна одна линия, менять её можно раз в 30 минут. Все линии бесплатны.') + '</p>';
      const cname = (id) => t(C.CITIES.find((c) => c.id === id).n);
      for (const line of C.ROUTES) {
        const need = E.routeNeeds(s, line), cur = s.route.id === line.id;
        const row = el('div', 'row nrt' + (cur ? ' cur' : ''));
        const info = el('div'); info.innerHTML = '<h3>' + cname(line.a) + ' — ' + cname(line.b) + '</h3><p>+3% · ' + t(C.CAT_NAMES[line.cat]) + '</p>';
        const st = el('p', 'nrs'); info.appendChild(st);
        const b = el('button', 'buy', ''); b.type = 'button';
        if (cur) { st.textContent = E.routeActive(s) ? t('Линия работает') : t('Линия ждёт: нужен бизнес этой отрасли с менеджером'); b.textContent = t('Включена'); b.disabled = true; }
        else if (need.cities) { st.textContent = t('Сначала откройте: {c}', { c: need.cities.map(cname).join(', ') }); b.textContent = t('Закрыто'); b.disabled = true; }
        else if (need.biz) { st.textContent = t('Нужен бизнес категории «{c}» с менеджером', { c: t(C.CAT_NAMES[line.cat]) }); b.textContent = t('Закрыто'); b.disabled = true; }
        else {
          const d = G.routeDelta(s, line.id, time);
          st.textContent = t('Изменение дохода: {d}/сек', { d: (d >= 0 ? '+' : '−') + fmt(Math.abs(d), 2) }) + (wait > 0 ? ' · ' + t('Менять можно через {t}', { t: dur(wait) }) : '');
          b.textContent = t('Включить'); b.disabled = wait > 0; b.className = 'buy' + (wait > 0 ? '' : ' ready');
          b.onclick = () => { const r = G.activateRoute(S(), line.id, x.tn()); x.toast(t(r.msg, r.vars ? { m: r.vars.m } : undefined)); x.sound.play(r.ok ? 'buy' : 'error'); x.persist(); x.tick(true); };
        }
        row.appendChild(info); row.appendChild(b); root.appendChild(row);
      }
    }
    return { root, upd };
  }

  /* ---- отчёт управляющего (Финансы) ---- */
  function report() {
    const root = el('div', 'panel nreport');
    let cand = [], candSig = '', outSig = '';
    function upd(force) {
      const s = S(), time = x.tn(), sg = R.econSig(s);
      if (force || sg !== candSig) { candSig = sg; cand = R.candidates(s, time); }
      const sm = R.summary(s, time, cand);
      const key = JSON.stringify([sg, sm.best && sm.best.id, sm.best && sm.best.kind, Math.floor(s.cash / 1), getLang(), sm.trend.ready, sm.trend.minutes]);
      if (key === outSig) return; outSig = key;
      root.innerHTML = '<h2>' + t('Отчёт управляющего') + '</h2>';
      const line = (a, b) => root.appendChild(el('div', 'frow', '<span>' + a + '</span><b>' + b + '</b>'));
      if (!sm.top.length) { root.appendChild(el('p', '', t('Пока нет доходов для отчёта. Купите первый бизнес.'))); return; }
      root.appendChild(el('p', 'nsub', t('Главные источники дохода')));
      const tot = sm.top.reduce((a, b) => a + b.net, 0) || 1;
      sm.top.forEach((it) => line(t(it.name), fmt(it.net, 1) + t('/сек') + ' · ' + Math.round(it.net / Math.max(1e-9, E.ips(s, time)) * 100) + '%'));
      void tot;
      line(t('Расходы (зарплаты, обслуживание, налог)'), '−' + fmt(sm.costs, 1) + t('/сек'));
      line(t('Чистая прибыль'), fmt(sm.net, 1) + t('/сек'));
      root.appendChild(el('p', 'nsub', t('Лучшая доступная покупка по сроку окупаемости')));
      if (sm.best) {
        const b = sm.best; const name = b.kind === 'city' || b.kind === 'upgrade' || b.kind === 'venture' || b.kind === 'premium' || b.kind === 'property' ? t(b.name) : t(b.name);
        const kind = { venture: t('Купить'), manager: t('Нанять менеджера'), staff: t('Нанять сотрудника'), upgrade: t('Улучшение'), city: t('Открыть город'), property: t('Недвижимость'), branch: t('Филиал'), premium: t('Премиум-бизнес') }[b.kind];
        root.appendChild(el('p', 'nbest', '<b>' + kind + ': ' + name + '</b>'));
        line(t('Цена'), fmt(b.price)); line(t('Прирост дохода'), '+' + fmt(b.delta, 2) + t('/сек')); line(t('Окупаемость'), dur(b.payback * 1000));
        const go = el('button', 'ghost', t('Перейти к строке')); go.type = 'button'; go.onclick = () => x.focusRow(b.row); root.appendChild(go);
      } else root.appendChild(el('p', '', t('Сейчас нет доступной покупки с положительной отдачей. Копите капитал.')));
      if (sm.trend.ready) root.appendChild(el('p', 'note2', t('Чистая прибыль за последние {m} мин изменилась на {p}%', { m: sm.trend.spanMin, p: (sm.trend.pct >= 0 ? '+' : '') + sm.trend.pct.toFixed(0) })));
      else root.appendChild(el('p', 'note2', t('Сравнение с прошлым появится примерно через {m} мин: пока мало истории.', { m: Math.max(1, sm.trend.minutes) })));
      root.appendChild(el('p', 'note2', t('Отчёт считает изменения дохода на копии состояния и ничего не покупает сам. Доходность акций не прогнозируется.')));
    }
    return { root, upd };
  }

  /* ---- коллекция (Цели) ---- */
  function collection() {
    const root = el('div', 'panel ncoll');
    let sig = '';
    function upd() {
      const s = S(), c = s.coll, key = JSON.stringify([c, s.north && s.north.ct.tok, getLang(), visible()]); if (key === sig) return; sig = key;
      root.innerHTML = '<h2>' + t('Коллекция') + '</h2>';
      const show = visible() || !!s.north;
      if (show) { const b = el('button', 'cta', eventName() + ' ›'); b.type = 'button'; b.onclick = () => x.setTab('north'); root.appendChild(b); }
      root.appendChild(el('p', 'nsub', t('Памятные знаки')));
      root.appendChild(el('p', c.marks.master ? 'ntext got' : 'ntext', c.marks.master ? '★ ' + t('Хозяин Севера') : t('Хозяин Севера: восстановите весь порт')));
      root.appendChild(el('p', 'nsub', t('Открытки')));
      [0, 1, 2].forEach((i) => { const d = c.cards[NL.DISTRICTS[i]]; root.appendChild(el('div', 'nrow' + (d ? ' got' : ''), '<div><h3>' + dName(i) + '</h3><p>' + (d ? t('Дата: {d}', { d }) : t('Ещё не получена')) + '</p></div>')); });
      root.appendChild(el('p', 'nsub', t('Украшения порта')));
      C.NORTH_DECOR.forEach((d) => { const got = !!c.decor[d.id]; root.appendChild(el('div', 'nrow' + (got ? ' got' : ''), '<div><h3>' + decorName(d.id) + '</h3><p>' + (got ? (c.decor[d.id] === 1 ? t('Включено') : t('Выключено')) : t('Откроется за {n} жетонов', { n: d.at })) + '</p></div>')); });
      if (c.theme) root.appendChild(el('p', 'note2', t('Тема «Полярная ночь» доступна в настройках.')));
    }
    return { root, upd };
  }
  const reset = () => { hosts.length = 0; clearTimeout(animTimer); };
  return { hero, view, routes, report, collection, doSend, reset };
}
