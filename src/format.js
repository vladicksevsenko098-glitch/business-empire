// Форматирование больших чисел: K, M, B, T … Dc, дальше научная запись (1.23e45).
// Язык отображения чисел: запятая как десятичный знак для европейских языков. Величина игровой валюты от региона не зависит.
let numLang = 'en';
const COMMA = ['pl', 'uk', 'de', 'es', 'pt-BR', 'fr', 'tr', 'it'];
export function setNumLang(code) { numLang = code || 'en'; }
const loc = (s) => (COMMA.includes(numLang) ? s.replace('.', ',') : s);
const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function fmt(n, d = 0) { return loc(fmtRaw(n, d)); }
function fmtRaw(n, d = 0) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '0';
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '0';
  if (n < 0) return '-' + fmtRaw(-n, d);
  if (n < 1000) {
    if (!d) return String(Math.floor(n));
    const p = Math.pow(10, d);
    return String(Math.round(n * p) / p);
  }
  let i = 0, v = n;
  while (v >= 1000 && i < SUF.length - 1) { v /= 1000; i++; }
  if (v >= 1000) return n.toExponential(2).replace('e+', 'e'); // выше Dc
  let s = v.toFixed(2);
  if (parseFloat(s) >= 1000 && i < SUF.length - 1) { v /= 1000; i++; s = v.toFixed(2); } // 999.999 → 1.00 следующий разряд
  return s + ' ' + SUF[i];
}

// Множитель: ×1.5 / ×12.3 / ×1.20 K
export function fmtMult(g) {
  return '×' + (g >= 100 ? fmt(g) : loc(g.toFixed(2).replace(/\.?0+$/, '')));
}

// Часы и минуты: через Intl (единицы на языке игрока), при отсутствии поддержки — резервный формат «3 ч 20 мин» из словаря
export function fmtDur(h, m, lang, fallback) {
  const code = lang || numLang;
  try {
    const nf = (unit, v) => new Intl.NumberFormat(code, { style: 'unit', unit, unitDisplay: 'narrow', maximumFractionDigits: 0 }).format(v);
    if (h > 0) return nf('hour', h) + ' ' + nf('minute', m);
    return nf('minute', m);
  } catch (e) { return fallback ? fallback(h, m) : (h > 0 ? h + ' h ' : '') + m + ' min'; }
}
