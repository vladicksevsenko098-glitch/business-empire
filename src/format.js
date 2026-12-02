// Форматирование больших чисел: K, M, B, T … Dc, дальше научная запись (1.23e45).
const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function fmt(n, d = 0) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '0';
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '0';
  if (n < 0) return '-' + fmt(-n, d);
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
  return '×' + (g >= 100 ? fmt(g) : g.toFixed(2).replace(/\.?0+$/, ''));
}
