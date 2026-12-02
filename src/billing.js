// Платежи. Это «шов» между игрой и магазином приложений.
// Сейчас режим 'test': покупка подтверждается заглушкой, деньги не списываются, а квитанция помечена TEST.
// Реальные платежи НЕ подключены. Для Google Play нужно: Play Billing в оболочке приложения → покупка → квитанция уходит
// на ваш сервер → сервер проверяет её в Google Play Developer API (секретные ключи только на сервере) → сервер подтверждает
// начисление, и только тогда игра вызывает grantPack(). Клиент никогда не решает сам, что покупка прошла.
export const BILLING_MODE = 'test'; // 'test' | 'live' (live не работает, пока нет сервера)

let counter = 0;
const PLAY = 'https://play.google.com/billing';

// env.win — окно браузера (для тестов подставляется заглушка), env.verify(token, packId) — серверная проверка покупки.
export function createBilling(mode = BILLING_MODE, now = () => Date.now(), rnd = Math.random, env = {}) {
  return {
    mode,
    // Возвращает { ok, receipt } или { ok:false, reason }
    async purchase(packId) {
      if (mode === 'test') {
        counter++;
        return { ok: true, test: true, receipt: 'TEST-' + now().toString(36) + '-' + counter + '-' + Math.floor(rnd() * 1e6).toString(36) };
      }
      if (mode !== 'live') return { ok: false, reason: 'not_configured' };
      // Боевой режим: Digital Goods API внутри Android-приложения (TWA). Без серверной проверки он не работает намеренно.
      const w = env.win || (typeof window !== 'undefined' ? window : null);
      if (!env.verify) return { ok: false, reason: 'not_configured' };
      // Android-приложение на Capacitor: плагин NativePurchases (Google Play Billing). Покупка расходуется сразу (isConsumable),
      // поэтому токен нужно проверить на сервере; если сервер недоступен, токен возвращается в поле token для повторной проверки.
      if (env.native) {
        let tx; try { tx = await env.native.purchaseProduct({ productIdentifier: packId, productType: 'inapp', isConsumable: true }); } catch (e) { return { ok: false, reason: 'cancelled' }; }
        const tk = tx && tx.purchaseToken;
        if (typeof tk !== 'string' || tk.length < 20) return { ok: false, reason: 'no_token' };
        let vv; try { vv = await env.verify(tk, packId); } catch (e) { vv = { ok: false }; }
        if (!vv || vv.ok !== true) return { ok: false, reason: 'not_verified', token: tk, packId };
        return { ok: true, receipt: tk, finish: async () => {} };
      }
      if (!w || typeof w.getDigitalGoodsService !== 'function' || typeof w.PaymentRequest !== 'function') return { ok: false, reason: 'unavailable' };
      let svc, res;
      try {
        svc = await w.getDigitalGoodsService(PLAY);
        res = await new w.PaymentRequest([{ supportedMethods: PLAY, data: { sku: packId } }]).show();
      } catch (e) { return { ok: false, reason: 'cancelled' }; }
      const token = res && res.details && res.details.purchaseToken;
      if (typeof token !== 'string' || token.length < 20) { try { await res.complete('fail'); } catch (e) { /* не критично */ } return { ok: false, reason: 'no_token' }; }
      let v; try { v = await env.verify(token, packId); } catch (e) { v = { ok: false }; }
      if (!v || v.ok !== true) { try { await res.complete('fail'); } catch (e) { /* не критично */ } return { ok: false, reason: 'not_verified' }; }
      // finish() вызывают после начисления: подтверждаем и «потребляем» покупку, чтобы алмазы можно было купить снова
      return { ok: true, receipt: token, finish: async () => { try { await svc.consume(token); await res.complete('success'); } catch (e) { /* Google вернёт покупку в течение 3 дней: повторная выдача невозможна, квитанция уже учтена */ } } };
    },
  };
}
