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

function building(x, y, h, hue, seed, gold) {
  const w = TW / 2 * 0.8, d = TH / 2 * 0.8;
  const top = y - h;
  const L = gold ? col(42, 70, 38) : col(hue, 45, 34), R = gold ? col(42, 75, 48) : col(hue, 50, 46), T = gold ? col(46, 90, 68) : col(hue, 60, 66);
  let g = '<g class="bld">';
  g += '<polygon points="' + pt(x - w, y) + ' ' + pt(x, y + d) + ' ' + pt(x, top + d) + ' ' + pt(x - w, top) + '" fill="' + L + '"/>';
  g += '<polygon points="' + pt(x + w, y) + ' ' + pt(x, y + d) + ' ' + pt(x, top + d) + ' ' + pt(x + w, top) + '" fill="' + R + '"/>';
  g += '<polygon points="' + pt(x, top - d) + ' ' + pt(x + w, top) + ' ' + pt(x, top + d) + ' ' + pt(x - w, top) + '" fill="' + T + '"/>';
  // окна: светятся, часть мигает
  const rows = Math.max(1, Math.floor(h / 8));
  for (let i = 0; i < rows; i++) {
    const wy = y - 6 - i * 8;
    if (wy < top + 3) break;
    const lit = ((seed >> i) & 1) ? 1 : 0;
    g += '<polygon class="win' + (lit ? ' on' : '') + '" points="' + pt(x - w * .72, wy + d * .28) + ' ' + pt(x - w * .28, wy + d * .72) + ' ' + pt(x - w * .28, wy + d * .72 - 3.4) + ' ' + pt(x - w * .72, wy + d * .28 - 3.4) + '"/>';
    g += '<polygon class="win' + (lit ? '' : ' on') + '" points="' + pt(x + w * .28, wy + d * .72) + ' ' + pt(x + w * .72, wy + d * .28) + ' ' + pt(x + w * .72, wy + d * .28 - 3.4) + ' ' + pt(x + w * .28, wy + d * .72 - 3.4) + '"/>';
  }
  // антенна у высоких зданий
  if (h > 34) g += '<line x1="' + x + '" y1="' + (top - d) + '" x2="' + x + '" y2="' + (top - d - 9) + '" stroke="' + (gold ? col(46, 90, 68) : col(hue, 30, 80)) + '" stroke-width="1.4"/><circle cx="' + x + '" cy="' + (top - d - 9) + '" r="1.6" class="beacon"/>';
  return g + '</g>';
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
    if (owned) {
      const lv = it.prem ? 4 + Math.min(it.n, 4) : level(it.n);
      const h = 12 + lv * 9 + (it.prem ? 8 : 0);
      g += building(p.x, p.y, h, HUE[it.cat] || 200, hash(it.id), it.prem);
    }
  });
  return '<svg class="city" viewBox="0 0 280 176" role="img" aria-label="" preserveAspectRatio="xMidYMid slice">'
    + '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset="1" stop-color="var(--sky2)"/></linearGradient>'
    + '<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="var(--sun)" stop-opacity=".9"/><stop offset="1" stop-color="var(--sun)" stop-opacity="0"/></radialGradient></defs>'
    + '<rect width="280" height="176" fill="url(#sky)"/>'
    + '<circle cx="230" cy="34" r="34" fill="url(#glow)"/><circle cx="230" cy="34" r="9" fill="var(--sun)"/>'
    + '<g class="clouds"><ellipse class="cl c1" cx="60" cy="30" rx="22" ry="6"/><ellipse class="cl c2" cx="150" cy="18" rx="16" ry="4.5"/></g>'
    + g + '</svg>';
}
