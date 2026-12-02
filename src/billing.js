// Платежи. Это «шов» между игрой и магазином приложений.
// Сейчас режим 'test': покупка подтверждается заглушкой, деньги не списываются, а квитанция помечена TEST.
// Реальные платежи НЕ подключены. Для Google Play нужно: Play Billing в оболочке приложения → покупка → квитанция уходит
// на ваш сервер → сервер проверяет её в Google Play Developer API (секретные ключи только на сервере) → сервер подтверждает
// начисление, и только тогда игра вызывает grantPack(). Клиент никогда не решает сам, что покупка прошла.
export const BILLING_MODE = 'test'; // 'test' | 'live' (live не работает, пока нет сервера)

let counter = 0;
export function createBilling(mode = BILLING_MODE, now = () => Date.now(), rnd = Math.random) {
  return {
    mode,
    // Возвращает { ok, receipt } или { ok:false, reason }
    async purchase(packId) {
      if (mode === 'test') {
        counter++;
        return { ok: true, test: true, receipt: 'TEST-' + now().toString(36) + '-' + counter + '-' + Math.floor(rnd() * 1e6).toString(36) };
      }
      return { ok: false, reason: 'not_configured' }; // live без сервера не работает намеренно
    },
  };
}
