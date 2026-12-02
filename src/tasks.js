// Ежедневные и недельные задания. Набор заданий зависит только от даты (одинаков при каждом открытии игры).
import * as C from './config.js';
import * as E from './economy.js';

function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function pick(defs, n, seed) {
  const rnd = mulberry32(seed), pool = defs.slice(), out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

export function localDay(ms) { return Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / 864e5); }
export function dayKey(ms) { return 'd' + localDay(ms); }
export function weekKey(ms) { return 'w' + Math.floor((localDay(ms) + 3) / 7); } // недели с понедельника

export function statValue(S, stat) {
  if (stat === 'total') return S.total;
  if (stat === 'clicks') return S.clicks;
  return S.stats[stat] || 0;
}
function target(S, def, kind, tn) {
  if (def.money) return Math.max(C.TASK_MIN_EARN, E.ips(S, tn) * def[kind]);
  return def[kind];
}
function make(S, defs, kind, tn) {
  return defs.map((def) => ({ k: def.k, base: statValue(S, def.stat), target: target(S, def, kind, tn), claimed: false }));
}

// Создаёт или обновляет списки заданий по дате. Возвращает true, если что-то изменилось.
export function ensureTasks(S, tn) {
  const rank = E.rankIndex(S); let changed = false;
  const dk = dayKey(tn), wk = weekKey(tn);
  if (rank >= 1 && S.daily.key !== dk) {
    S.daily = { key: dk, list: make(S, pick(C.TASK_DEFS, C.DAILY_TASKS, hash(dk)), 'd', tn) }; changed = true;
  }
  if (rank >= 2 && S.weekly.key !== wk) {
    S.weekly = { key: wk, list: make(S, pick(C.TASK_DEFS, C.WEEKLY_TASKS, hash(wk + 'w')), 'w', tn) }; changed = true;
  }
  return changed;
}
export function progress(S, task) {
  const def = C.TASK_DEFS.find((d) => d.k === task.k);
  const cur = Math.max(0, statValue(S, def.stat) - task.base);
  return { def, cur: Math.min(cur, task.target), done: cur >= task.target };
}
export function taskReward(S, kind, tn) {
  const sec = kind === 'daily' ? C.DAILY_TASK_REWARD_SEC : C.WEEKLY_TASK_REWARD_SEC;
  return Math.max(C.TASK_REWARD_MIN, E.ips(S, tn) * sec);
}
