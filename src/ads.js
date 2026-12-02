// Реклама за награду. Сейчас тестовая заглушка: «ролик» — пауза в 5 секунд. Принудительной рекламы в игре нет.
// Для AdMob здесь будет вызов rewarded-ролика; награду выдаёт игра только после события «ролик досмотрен».
export const AD_MODE = 'test';
export function createAds(mode = AD_MODE, wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  return {
    mode,
    async showRewarded() {
      if (mode === 'test') { await wait(5000); return { ok: true, test: true }; }
      return { ok: false, reason: 'not_configured' };
    },
  };
}
