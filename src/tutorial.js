// Обучение: короткая цепочка подсказок. Шаг закрывается сам, когда игрок сделал нужное действие.
// S.tut — номер текущего шага; значение >= STEPS.length означает «обучение закончено или пропущено».
export const STEPS = [
  { k: 'work', text: 'Нажимайте «Работать», чтобы заработать первые деньги.', done: (S) => S.clicks >= 5 },
  { k: 'buy', text: 'Накопите 15 и купите «Ларёк с кофе» на вкладке «Бизнесы».', done: (S) => (S.owned.cafe || 0) >= 1 },
  { k: 'mgr', text: 'Наймите менеджера: без него бизнес даёт только половину дохода.', done: (S) => Object.keys(S.mgr).some((k) => S.mgr[k]) },
  { k: 'fin', text: 'Откройте вкладку «Финансы»: там видно, куда уходят зарплаты, обслуживание и налог.', done: (S, ctx) => ctx.tab === 'fin' },
  { k: 'up', text: 'Во вкладке «Развитие» можно умножить доход и снизить налог.', done: (S, ctx) => ctx.tab === 'up' },
  { k: 'goal', text: 'Во вкладке «Цели» ждут награда дня, звания и задания. Удачи!', done: (S, ctx) => ctx.tab === 'goal' },
];
export function currentStep(S) { return STEPS[S.tut] || null; }
// Двигает обучение вперёд, пока текущий шаг выполнен. Возвращает true, если шаг сменился.
export function advance(S, ctx = {}) {
  let changed = false;
  while (S.tut < STEPS.length && STEPS[S.tut].done(S, ctx)) { S.tut++; changed = true; }
  return changed;
}
export function skip(S) { S.tut = STEPS.length; }
export function restart(S) { S.tut = 0; }
