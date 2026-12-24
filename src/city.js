// Изометрический город: чисто визуальный слой. Не влияет на экономику и сохранения, читает только S.owned и S.pre.
// Каждый купленный бизнес — здание на своём участке. Чем больше куплено, тем оно выше. Премиум-бизнесы — золотые башни.
const TW = 40, TH = 20;           // размеры ромба-участка
const COLS = 7;                    // участков в ряду
const OX = 112, OY = 72;           // смещение сетки
const HUE = { food: 24, retail: 205, industry: 215, tech: 262, finance: 150 };

function hash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function level(n) { return n <= 0 ? 0 : Math.min(5, 1 + Math.floor(Math.log2(n) / 1.35)); }
function col(h, s, l) { return 'hsl(' + h + ' ' + s + '% ' + l + '%)'; }
function pt(x, y) { return Math.round(x * 10) / 10 + ',' + Math.round(y * 10) / 10; }

// Подпись состояния: перерисовываем только когда что-то изменилось.
export function citySig(S, C) {
  let s = '';
  C.VENTURES.forEach((v) => { s += level(S.owned[v.id] || 0) + ','; });
  C.PREMIUM.forEach((p) => { s += ((S.pre && S.pre[p.id]) || 0) + ';'; });
  return s;
}

function plot(c, r) { return { x: OX + (c - r) * TW / 2, y: OY + (c + r) * TH / 2 }; }

// Точка на левой/правой грани: u вдоль грани (0..1), v высота над землёй.
function PL(x, y, w, d, u, v) { return pt(x - w + u * w, y + u * d - v); }
function PR(x, y, w, d, u, v) { return pt(x + u * w, y + d - u * d - v); }
function quadL(x, y, w, d, u0, u1, v0, v1) { return PL(x, y, w, d, u0, v0) + ' ' + PL(x, y, w, d, u1, v0) + ' ' + PL(x, y, w, d, u1, v1) + ' ' + PL(x, y, w, d, u0, v1); }
function quadR(x, y, w, d, u0, u1, v0, v1) { return PR(x, y, w, d, u0, v0) + ' ' + PR(x, y, w, d, u1, v0) + ' ' + PR(x, y, w, d, u1, v1) + ' ' + PR(x, y, w, d, u0, v1); }

// Тип здания по отрасли: разные формы, чтобы город не был «одинаковыми коробками».
function kind(id, cat, prem) {
  if (prem) return 'prem';
  if (id === 'space') return 'rocket';
  if (id === 'air') return 'hangar';
  if (cat === 'food') return 'cafe';
  if (cat === 'retail') return 'shop';
  if (cat === 'industry') return 'factory';
  if (cat === 'tech') return 'glass';
  return 'bank';
}

function building(x, y, h, hue, seed, k, id) {
  const wide = k === 'hangar' || k === 'factory' || k === 'shop';
  const sc = wide ? 0.88 : (k === 'cafe' ? 0.7 : 0.78);
  const w = TW / 2 * sc, d = TH / 2 * sc;
  const top = y - h;
  const gold = k === 'prem';
  const L = gold ? col(40, 65, 36) : k === 'glass' ? 'url(#gL)' : col(hue, 42, 33), R = gold ? col(44, 78, 48) : k === 'glass' ? 'url(#gR)' : col(hue, 50, 45), T = gold ? col(48, 92, 70) : col(hue, 55, 68);
  let g = '<g class="bld">';
  // тень на земле
  g += '<polygon class="shd" points="' + pt(x - w, y + 1) + ' ' + pt(x, y + d + 1) + ' ' + pt(x + w + h * .28, y - d * .0 + 1 + h * .1) + ' ' + pt(x + h * .28, y - d + 1 + h * .1) + '"/>';
  g += '<polygon points="' + pt(x - w, y) + ' ' + pt(x, y + d) + ' ' + pt(x, top + d) + ' ' + pt(x - w, top) + '" fill="' + L + '"/>';
  g += '<polygon points="' + pt(x + w, y) + ' ' + pt(x, y + d) + ' ' + pt(x, top + d) + ' ' + pt(x + w, top) + '" fill="' + R + '"/>';
  g += '<polygon points="' + pt(x, top - d) + ' ' + pt(x + w, top) + ' ' + pt(x, top + d) + ' ' + pt(x - w, top) + '" fill="' + T + '"/>';
  // окна по сеткам
  const cols = wide ? 3 : 2, floors = Math.max(1, Math.floor((h - 6) / 8));
  for (let i = 0; i < floors; i++) {
    for (let c = 0; c < cols; c++) {
      const u0 = (c + .18) / cols, u1 = (c + .78) / cols, v0 = 8 + i * 8, v1 = v0 + 4.6;
      if (v1 > h - 2) continue;
      const lit = ((seed >> (i * 3 + c)) & 1);
      g += '<polygon class="win' + (lit ? ' on' : '') + '" points="' + quadL(x, y, w, d, u0, u1, v0, v1) + '"/>';
      g += '<polygon class="win' + (lit ? '' : ' on') + '" points="' + quadR(x, y, w, d, u0, u1, v0, v1) + '"/>';
    }
  }
  // витрина и вход на первом этаже
  if (k === 'cafe' || k === 'shop') {
    g += '<polygon class="shopf" points="' + quadR(x, y, w, d, .12, .88, 1, 6.5) + '"/>';
    const a = k === 'cafe' ? '#e0483f' : '#14a6a0';
    g += '<polygon fill="' + a + '" points="' + PR(x, y, w, d, .06, 9) + ' ' + PR(x, y, w, d, .94, 9) + ' ' + pt(x + w * .94 + 3, y + d - d * .94 - 9 + 2.2) + ' ' + pt(x + w * .06 + 3, y + d - d * .06 - 9 + 2.2) + '"/>';
    g += '<polygon fill="rgba(255,255,255,.55)" points="' + PR(x, y, w, d, .3, 9) + ' ' + PR(x, y, w, d, .45, 9) + ' ' + pt(x + w * .45 + 3, y + d - d * .45 - 9 + 2.2) + ' ' + pt(x + w * .3 + 3, y + d - d * .3 - 9 + 2.2) + '"/>';
    g += '<polygon fill="rgba(255,255,255,.55)" points="' + PR(x, y, w, d, .6, 9) + ' ' + PR(x, y, w, d, .75, 9) + ' ' + pt(x + w * .75 + 3, y + d - d * .75 - 9 + 2.2) + ' ' + pt(x + w * .6 + 3, y + d - d * .6 - 9 + 2.2) + '"/>';
  }
  if (k === 'factory') {
    // дымовые трубы и дым
    for (let c = 0; c < 2; c++) {
      const cx = x - w * .35 + c * w * .55, cy = top - d * .1 - c * 1;
      g += '<rect x="' + (cx - 2) + '" y="' + (cy - 12) + '" width="4" height="12" fill="' + col(hue, 20, 28) + '"/><rect x="' + (cx - 2.4) + '" y="' + (cy - 13) + '" width="4.8" height="2" fill="' + col(0, 70, 50) + '"/>';
      g += '<circle class="smoke s' + c + '" cx="' + cx + '" cy="' + (cy - 15) + '" r="3"/>';
    }
    // пилообразная крыша
    g += '<polygon fill="' + col(hue, 40, 55) + '" points="' + pt(x - w * .8, top - d * .2) + ' ' + pt(x - w * .3, top - d * .2 - 5) + ' ' + pt(x - w * .3, top - d * .2) + '"/>';
  }
  if (k === 'glass' || k === 'bank') {
    g += '<rect x="' + (x - 1) + '" y="' + (top - d - 7) + '" width="2" height="7" fill="' + col(hue, 15, 80) + '"/><circle cx="' + x + '" cy="' + (top - d - 7.5) + '" r="1.6" class="beacon"/>';
  }
  if (k === 'bank') {
    // колонны у входа
    for (let c = 0; c < 4; c++) { const u = .18 + c * .21; g += '<polygon fill="rgba(255,255,255,.55)" points="' + quadR(x, y, w, d, u, u + .07, 0, Math.min(h - 3, 14)) + '"/>'; }
    g += '<polygon fill="' + col(46, 85, 62) + '" points="' + pt(x - w, top) + ' ' + pt(x, top + d) + ' ' + pt(x + w, top) + ' ' + pt(x + w, top - 2.2) + ' ' + pt(x, top + d - 2.2) + ' ' + pt(x - w, top - 2.2) + '"/>';
  }
  if (k === 'hangar') {
    g += '<polygon fill="' + col(hue, 35, 62) + '" points="' + pt(x - w, top) + ' ' + pt(x, top - d - 3) + ' ' + pt(x + w, top) + ' ' + pt(x, top + d) + '" opacity=".55"/>';
    g += '<polygon fill="rgba(255,255,255,.85)" class="plane" points="' + pt(x - 5, top - d - 4) + ' ' + pt(x + 6, top - d - 4) + ' ' + pt(x + 1, top - d - 6) + '"/>';
  }
  if (k === 'rocket') {
    g += '<polygon fill="#f4f6fb" points="' + pt(x - 3, top) + ' ' + pt(x - 3, top - 18) + ' ' + pt(x, top - 26) + ' ' + pt(x + 3, top - 18) + ' ' + pt(x + 3, top) + '"/><polygon fill="#e0483f" points="' + pt(x - 3, top - 18) + ' ' + pt(x, top - 26) + ' ' + pt(x + 3, top - 18) + '"/><circle cx="' + x + '" cy="' + (top - 12) + '" r="1.6" fill="#6ab8ff"/><polygon class="flame" points="' + pt(x - 2, top) + ' ' + pt(x, top + 6) + ' ' + pt(x + 2, top) + '"/>';
  }
  if (k === 'prem') {
    g += '<polygon fill="' + col(46, 95, 75) + '" points="' + pt(x - 3, top - d) + ' ' + pt(x, top - d - 18) + ' ' + pt(x + 3, top - d) + '"/><circle class="glowp" cx="' + x + '" cy="' + (top - d - 18) + '" r="3"/>';
    g += '<polygon fill="rgba(255,240,170,.55)" points="' + quadR(x, y, w, d, .35, .65, 0, 9) + '"/>';
  }
  return g + '</g>';
}

function tree(x, y, seed) {
  const o = (seed % 7) - 3, r = 4.2 + (seed % 3) * .6;
  return '<g class="tree"><rect x="' + (x + o - .8) + '" y="' + (y - 4) + '" width="1.6" height="5" fill="#6b4a2b"/><circle cx="' + (x + o) + '" cy="' + (y - 7.5) + '" r="' + r + '" fill="' + col(130 + (seed % 20), 45, 36) + '"/><circle cx="' + (x + o - 1.4) + '" cy="' + (y - 8.8) + '" r="' + (r * .55) + '" fill="' + col(132 + (seed % 20), 50, 48) + '"/></g>';
}

export function renderCity(S, C) {
  const items = [];
  C.VENTURES.forEach((v, i) => items.push({ id: v.id, i, cat: v.cat, n: S.owned[v.id] || 0, prem: 0 }));
  C.PREMIUM.forEach((p, k) => items.push({ id: p.id, i: C.VENTURES.length + k, cat: p.cat, n: (S.pre && S.pre[p.id]) || 0, prem: 1 }));
  let g = '';
  // участки (рисуем от дальних к ближним)
  const cells = items.map((it) => ({ it, c: it.i % COLS, r: Math.floor(it.i / COLS) })).sort((a, b) => (a.c + a.r) - (b.c + b.r) || a.r - b.r);
  cells.forEach(({ it, c, r }) => {
    const p = plot(c, r);
    const hw = TW / 2, hh = TH / 2;
    const owned = it.prem ? it.n > 0 : it.n > 0;
    g += '<polygon class="plot' + (owned ? ' own' : '') + '" points="' + pt(p.x, p.y - hh) + ' ' + pt(p.x + hw, p.y) + ' ' + pt(p.x, p.y + hh) + ' ' + pt(p.x - hw, p.y) + '"/>';
    if (!owned) { g += tree(p.x - 6, p.y + 2, hash(it.id)) + tree(p.x + 7, p.y - 1, hash(it.id) >> 3); }
    if (owned) {
      const lv = it.prem ? 4 + Math.min(it.n, 4) : level(it.n);
      const h = 12 + lv * 9 + (it.prem ? 8 : 0);
      g += building(p.x, p.y, h, HUE[it.cat] || 200, hash(it.id), kind(it.id, it.cat, it.prem), it.id);
    }
  });
  return '<svg class="city" viewBox="0 0 280 176" role="img" aria-label="" preserveAspectRatio="xMidYMid slice">'
    + '<defs><linearGradient id="gL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb4e8"/><stop offset="1" stop-color="#2b6fa8"/></linearGradient><linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad8f5"/><stop offset="1" stop-color="#4a98cf"/></linearGradient><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset="1" stop-color="var(--sky2)"/></linearGradient>'
    + '<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="var(--sun)" stop-opacity=".9"/><stop offset="1" stop-color="var(--sun)" stop-opacity="0"/></radialGradient></defs>'
    + '<rect width="280" height="176" fill="url(#sky)"/>'
    + '<circle cx="230" cy="34" r="34" fill="url(#glow)"/><circle cx="230" cy="34" r="9" fill="var(--sun)"/>'
    + '<g class="clouds"><ellipse class="cl c1" cx="60" cy="30" rx="22" ry="6"/><ellipse class="cl c2" cx="150" cy="18" rx="16" ry="4.5"/></g>'
    + g + '</svg>';
}
