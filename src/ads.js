// Реклама за награду. Принудительной рекламы в игре нет: ролик показывается только по кнопке игрока.
// Режимы: 'test' — заглушка-пауза 5 секунд (сайт и claude.ai); 'admob' — настоящий AdMob внутри Android-приложения (Capacitor).
// Награду выдаёт игра только если ролик досмотрен (событие Rewarded).
import * as C from './config.js';

export const AD_MODE = 'test';

function nativePlugins() { return typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor.Plugins : null; }

export function createAds(mode, wait = (ms) => new Promise((r) => setTimeout(r, ms)), env = {}) {
  const plugins = env.plugins !== undefined ? env.plugins : nativePlugins();
  const m = mode || (plugins && plugins.AdMob ? 'admob' : AD_MODE);
  const testing = !C.ADMOB_REWARDED_ID || C.ADMOB_TEST_ADS; // тестовые объявления, пока нет ID или включён флаг ADMOB_TEST_ADS
  let inited = false;
  return {
    mode: m, testing,
    async showRewarded() {
      if (m === 'test') { await wait(5000); return { ok: true, test: true }; }
      if (m !== 'admob') return { ok: false, reason: 'not_configured' };
      const A = plugins && plugins.AdMob; if (!A) return { ok: false, reason: 'unavailable' };
      let rewarded = false, h = null;
      try {
        if (!inited) { await A.initialize({ initializeForTesting: testing }); inited = true; }
        h = await A.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
        await A.prepareRewardVideoAd({ adId: C.ADMOB_REWARDED_ID || C.ADMOB_TEST_REWARDED_ID, isTesting: testing });
        const item = await A.showRewardVideoAd(); if (item) rewarded = true;
      } catch (e) { return { ok: false, reason: 'failed' }; } finally { try { if (h && h.remove) await h.remove(); } catch (e) { /* не критично */ } }
      return rewarded ? { ok: true, test: testing } : { ok: false, reason: 'not_rewarded' };
    },
  };
}
