// Панорама порта под северным сиянием: собственная векторная графика, без внешних картинок.
// Каждый район имеет четыре стадии (рубежи 10, 20, 30, 40 очков). Анимации выключаются классом .calm и системной настройкой «без движения».
import { goal } from './north.js';

const f = (n) => Math.round(n * 10) / 10;
const stage = (p) => Math.min(4, Math.floor(p / 10));

// Детерминированный псевдослучайный разброс: снег и звёзды одинаковы при каждой перерисовке
function rnd(i, k) { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }

function market(x, st) {
  let g = '<g class="d-market">';
  g += '<ellipse cx="' + (x + 45) + '" cy="109" rx="40" ry="3.5" fill="#dff2ff" opacity=".35"/>';
  if (st >= 1) {
    g += '<polygon points="' + [x + 6, 108, x + 22, 87, x + 38, 108].join(' ') + '" fill="#e0584f"/><polygon points="' + [x + 22, 87, x + 38, 108, x + 22, 108].join(' ') + '" fill="#b8403a"/>';
    g += '<polygon points="' + [x + 34, 108, x + 48, 92, x + 62, 108].join(' ') + '" fill="#f2a93b"/><polygon points="' + [x + 48, 92, x + 62, 108, x + 48, 108].join(' ') + '" fill="#cf8a22"/>';
    g += '<rect x="' + (x + 18) + '" y="100" width="8" height="8" fill="#ffe9a6" class="lamp"/><rect x="' + (x + 44) + '" y="101" width="7" height="7" fill="#ffe9a6" class="lamp l2"/>';
  } else g += '<ellipse cx="' + (x + 30) + '" cy="106" rx="14" ry="4" fill="#eaf6ff" opacity=".8"/><rect x="' + (x + 28) + '" y="96" width="2" height="12" fill="#7a5b3a"/>';
  if (st >= 2) {
    g += '<path d="M' + (x + 2) + ' 86 Q' + (x + 36) + ' 98 ' + (x + 70) + ' 86" fill="none" stroke="#cfe8ff" stroke-width=".7"/>';
    for (let i = 0; i < 7; i++) { const u = i / 6, px = x + 2 + u * 68, py = 86 + Math.sin(u * Math.PI) * 6.2; g += '<circle class="bulb b' + (i % 3) + '" cx="' + f(px) + '" cy="' + f(py) + '" r="1.6" fill="' + ['#ffd166', '#6ee7d6', '#ff8fa3'][i % 3] + '"/>'; }
  }
  if (st >= 3) {
    g += '<ellipse cx="' + (x + 46) + '" cy="116" rx="32" ry="6.5" fill="#bfe9ff" opacity=".9"/><ellipse cx="' + (x + 46) + '" cy="116" rx="32" ry="6.5" fill="none" stroke="#fff" stroke-width=".8" opacity=".8"/>';
    g += '<path d="M' + (x + 28) + ' 117 q10 -4 20 0 t20 -1" fill="none" stroke="#5fb3e8" stroke-width=".9"/><circle class="skater" cx="' + (x + 40) + '" cy="113" r="1.6" fill="#ff6b6b"/>';
  }
  if (st >= 4) {
    const tx = x + 82;
    g += '<polygon points="' + [tx - 11, 108, tx, 80, tx + 11, 108].join(' ') + '" fill="#2f8f5b"/><polygon points="' + [tx - 9, 94, tx, 70, tx + 9, 94].join(' ') + '" fill="#37a86a"/><polygon points="' + [tx - 7, 82, tx, 60, tx + 7, 82].join(' ') + '" fill="#47bf7d"/>';
    g += '<polygon class="star" points="' + [tx, 52, tx + 2, 58, tx + 7, 58, tx + 3, 62, tx + 4.5, 67, tx, 64, tx - 4.5, 67, tx - 3, 62, tx - 7, 58, tx - 2, 58].join(' ') + '" fill="#ffd54f"/>';
    [[-4, 90], [4, 98], [-2, 76], [3, 70]].forEach(([dx, y], i) => { g += '<circle class="bulb b' + (i % 3) + '" cx="' + (tx + dx) + '" cy="' + y + '" r="1.5" fill="' + ['#ff6b6b', '#ffd166', '#6ee7d6'][i % 3] + '"/>'; });
    g += '<rect x="' + (tx - 2) + '" y="108" width="4" height="4" fill="#6b4a2b"/>';
  }
  return g + '</g>';
}

function yard(x, st, flag) {
  let g = '<g class="d-yard">';
  g += '<rect x="' + x + '" y="108" width="96" height="3" fill="#3b5774"/>';
  if (st >= 1) {
    g += '<rect x="' + (x + 8) + '" y="62" width="4" height="46" fill="#f2b134"/><rect x="' + (x + 8) + '" y="62" width="48" height="3.4" fill="#f2b134"/>';
    g += '<path d="M' + (x + 10) + ' 62 L' + (x + 34) + ' 62 M' + (x + 10) + ' 70 L' + (x + 26) + ' 62" stroke="#c98a14" stroke-width=".8"/>';
    g += '<g class="hook"><line x1="' + (x + 50) + '" y1="65" x2="' + (x + 50) + '" y2="80" stroke="#d7e6f4" stroke-width=".9"/><rect x="' + (x + 47) + '" y="80" width="6" height="4" fill="#d7e6f4"/></g>';
  } else g += '<rect x="' + (x + 30) + '" y="102" width="24" height="6" fill="#4b6a88"/>';
  if (st >= 2) g += '<polygon points="' + [x + 16, 108, x + 70, 108, x + 63, 94, x + 24, 94].join(' ') + '" fill="#6b88a6"/><rect x="' + (x + 28) + '" y="88" width="26" height="6" fill="#8aa5c0"/>';
  if (st >= 3) {
    g += '<g class="ibk"><polygon points="' + [x + 44, 116, x + 100, 116, x + 108, 106, x + 38, 106].join(' ') + '" fill="#d94b3d"/><rect x="' + (x + 44) + '" y="106" width="56" height="2.6" fill="#fff" opacity=".85"/>';
    g += '<rect x="' + (x + 60) + '" y="94" width="22" height="12" fill="#f2f6fa"/><rect x="' + (x + 66) + '" y="86" width="10" height="8" fill="#e5ecf3"/><rect x="' + (x + 70) + '" y="78" width="4" height="8" fill="#d94b3d"/>';
    g += '<rect class="lamp" x="' + (x + 63) + '" y="97" width="4" height="3" fill="#ffe9a6"/><rect class="lamp l2" x="' + (x + 72) + '" y="97" width="4" height="3" fill="#ffe9a6"/></g>';
  }
  if (st >= 4) {
    g += '<rect x="' + (x + 2) + '" y="96" width="14" height="12" fill="#6f8aa6"/><rect class="lamp" x="' + (x + 5) + '" y="99" width="3" height="3" fill="#ffe9a6"/><rect class="lamp l2" x="' + (x + 10) + '" y="99" width="3" height="3" fill="#ffe9a6"/>';
    g += '<rect x="' + (x + 70) + '" y="102" width="9" height="6" fill="#3aa89b"/><rect x="' + (x + 80) + '" y="102" width="9" height="6" fill="#e8913a"/><rect x="' + (x + 75) + '" y="96" width="9" height="6" fill="#d8574a"/>';
  }
  if (flag) g += '<rect x="' + (x + 55) + '" y="50" width="1.2" height="14" fill="#cfd8e2"/><polygon class="flag" points="' + [x + 56, 50, x + 68, 53, x + 56, 56.5].join(' ') + '" fill="#e0483f"/>';
  return g + '</g>';
}

function light(x, st) {
  let g = '<g class="d-light">';
  g += '<ellipse cx="' + (x + 48) + '" cy="109" rx="34" ry="3.4" fill="#dff2ff" opacity=".4"/>';
  if (st === 0) return g + '<rect x="' + (x + 38) + '" y="104" width="20" height="4" fill="#4b6a88"/></g>';
  if (st === 1) {
    g += '<rect x="' + (x + 38) + '" y="76" width="22" height="32" fill="none" stroke="#c9a86a" stroke-width="1.1"/>';
    g += '<path d="M' + (x + 38) + ' 108 L' + (x + 60) + ' 92 M' + (x + 38) + ' 92 L' + (x + 60) + ' 76 M' + (x + 38) + ' 76 L' + (x + 60) + ' 60" stroke="#c9a86a" stroke-width=".8" fill="none"/>';
    return g + '</g>';
  }
  g += '<polygon points="' + [x + 38, 108, x + 43, 66, x + 55, 66, x + 60, 108].join(' ') + '" fill="#f2f6fa"/>';
  g += '<polygon points="' + [x + 40.5, 90, x + 41.5, 80, x + 56.5, 80, x + 57.5, 90].join(' ') + '" fill="#d94b3d"/><polygon points="' + [x + 38.9, 106, x + 39.6, 99, x + 58.4, 99, x + 59.1, 106].join(' ') + '" fill="#d94b3d"/>';
  g += '<rect x="' + (x + 41) + '" y="62" width="16" height="4" fill="#3a4a5d"/>';
  if (st >= 3) {
    g += '<rect x="' + (x + 43) + '" y="53" width="12" height="9" fill="#2a3b4f"/><circle class="lampglow" cx="' + (x + 49) + '" cy="57.5" r="8.5" fill="#ffe08a" opacity=".35"/><circle cx="' + (x + 49) + '" cy="57.5" r="3.6" fill="#ffe08a"/>';
    g += '<polygon points="' + [x + 42, 53, x + 49, 46, x + 56, 53].join(' ') + '" fill="#d94b3d"/>';
  } else g += '<polygon points="' + [x + 42, 66, x + 49, 59, x + 56, 66].join(' ') + '" fill="#d94b3d"/>';
  if (st >= 4) g += '<g class="beam" style="transform-origin:' + (x + 49) + 'px 57.5px"><polygon points="' + [x + 49, 57.5, x + 49 + 95, 47, x + 49 + 95, 68].join(' ') + '" fill="url(#nbeam)"/></g>';
  return g + '</g>';
}

function snow(n, layer) {
  let g = '<g class="snow s' + layer + '">';
  for (let i = 0; i < n; i++) {
    const x = f(rnd(i, layer) * 320), r = f(0.7 + layer * 0.45 + rnd(i, 9) * 0.4), d = f(6 + layer * 3 + rnd(i, 4) * 4), dl = f(-rnd(i, 5) * 12);
    g += '<circle cx="' + x + '" cy="-4" r="' + r + '" style="animation-duration:' + d + 's;animation-delay:' + dl + 's"/>';
  }
  return g + '</g>';
}

// opts: { pts:[a,b,c], decor:{flag,garland,fountain,airship}, flakes: число снежинок на слой, anim: класс финальной анимации }
export function portSVG(o) {
  const p = o.pts || [0, 0, 0], st = p.map(stage), dc = o.decor || {};
  const flakes = Math.max(0, o.flakes == null ? 12 : o.flakes);
  let s = '<svg class="portsvg" viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + (o.label || '').replace(/"/g, '&quot;') + '">';
  s += '<defs><linearGradient id="nsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#081733"/><stop offset=".55" stop-color="#12456a"/><stop offset="1" stop-color="#1d7a80"/></linearGradient>'
    + '<linearGradient id="nau1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#36dfba" stop-opacity="0"/><stop offset=".5" stop-color="#36dfba" stop-opacity=".75"/><stop offset="1" stop-color="#36dfba" stop-opacity="0"/></linearGradient>'
    + '<linearGradient id="nau2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6bff" stop-opacity="0"/><stop offset=".5" stop-color="#8a6bff" stop-opacity=".6"/><stop offset="1" stop-color="#8a6bff" stop-opacity="0"/></linearGradient>'
    + '<linearGradient id="nbeam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6c8" stop-opacity=".75"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/></linearGradient></defs>';
  s += '<rect width="320" height="150" fill="url(#nsky)"/>';
  for (let i = 0; i < 16; i++) s += '<circle class="starp s' + (i % 3) + '" cx="' + f(rnd(i, 1) * 320) + '" cy="' + f(rnd(i, 2) * 46) + '" r="' + f(0.5 + rnd(i, 3) * 0.7) + '" fill="#fff"/>';
  s += '<g class="aurora"><path class="aur a1" d="M-20 52 C40 6 90 62 150 22 S260 4 340 40 L340 70 C260 38 200 62 150 50 S40 80 -20 74Z" fill="url(#nau1)"/>'
    + '<path class="aur a2" d="M-20 70 C50 30 110 72 170 40 S270 26 340 58 L340 80 C270 56 210 74 170 66 S60 92 -20 88Z" fill="url(#nau2)"/></g>';
  s += '<path d="M0 104 L30 76 L56 96 L96 60 L140 98 L186 70 L232 100 L276 72 L320 98 L320 108 L0 108Z" fill="#0e2c4a"/>';
  s += '<path d="M96 60 L108 73 L100 70 L96 76 L90 70 L84 73Z M186 70 L196 80 L189 77 L186 82 L180 77 L175 80Z M276 72 L286 82 L279 79 L276 84 L270 79 L266 82Z" fill="#dff2ff" opacity=".8"/>';
  s += '<rect y="108" width="320" height="42" fill="#0d3254"/><path d="M0 108 H320" stroke="#7fb4d8" stroke-width=".8" opacity=".6"/>';
  for (let i = 0; i < 6; i++) s += '<path d="M' + f(10 + i * 56) + ' ' + (122 + (i % 3) * 8) + ' h24" stroke="#5fa0c8" stroke-width=".8" opacity=".5"/>';
  s += market(10, st[0]) + yard(112, st[1], !!dc.flag) + light(214, st[2]);
  if (dc.garland) {
    s += '<path d="M6 88 Q80 104 160 90 T314 88" fill="none" stroke="#cfe8ff" stroke-width=".7" opacity=".9"/>';
    for (let i = 0; i < 13; i++) { const u = i / 12, x = 6 + u * 308, y = 88 + Math.sin(u * Math.PI * 2) * 3 + Math.sin(u * Math.PI) * 6; s += '<circle class="bulb b' + (i % 3) + '" cx="' + f(x) + '" cy="' + f(y) + '" r="1.7" fill="' + ['#ffd166', '#6ee7d6', '#ff8fa3', '#9ec5ff'][i % 4] + '"/>'; }
  }
  if (dc.fountain) s += '<g class="fountain"><ellipse cx="160" cy="126" rx="12" ry="3" fill="#bfe9ff"/><path d="M160 125 q-7 -16 -12 -3 M160 125 q0 -24 0 -4 M160 125 q7 -16 12 -3" fill="none" stroke="#e8f8ff" stroke-width="1.4" stroke-linecap="round"/><circle class="bulb b1" cx="160" cy="103" r="1.5" fill="#fff"/></g>';
  if (dc.airship) s += '<g class="airship"><ellipse cx="0" cy="0" rx="17" ry="6" fill="#eaf4ff"/><ellipse cx="0" cy="1.5" rx="17" ry="4" fill="#bcd3ea" opacity=".6"/><rect x="-5" y="5.5" width="10" height="3.4" rx="1" fill="#4a6a88"/><polygon points="-17,0 -23,-5 -23,5" fill="#d94b3d"/><circle cx="6" cy="-1" r="1.3" fill="#ffd166" class="lamp"/></g>';
  if (flakes) s += snow(flakes, 1) + snow(flakes, 2) + (flakes > 4 ? snow(Math.max(2, Math.round(flakes / 2)), 3) : '');
  return s + '</svg>';
}

// Сколько снежинок на слой: на слабых устройствах всего не больше 24 (3 слоя по 8 — 8 + 8 + 4 = 20), на обычных до 42
export function flakeCount(env) {
  const nav = env || (typeof navigator !== 'undefined' ? navigator : {});
  const weak = (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.deviceMemory && nav.deviceMemory <= 2);
  return weak ? 8 : 16;
}
export const SNOW_MAX_WEAK = 24;
