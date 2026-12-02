// ЧЕРНОВИК серверной проверки покупки Google Play. НЕ РАЗВЁРНУТ и НЕ ПОДКЛЮЧЁН к игре (BILLING_MODE='test').
// Идея: приложение присылает purchaseToken, а сервер сам спрашивает у Google, оплачен ли он, и только потом начисляет алмазы.
// Секреты (ключ сервисного аккаунта Google) хранятся только в Supabase Secrets, в игру они не попадают.
//
// Что нужно до включения (всё только с разрешения владельца игры):
//  1. Аккаунт разработчика Google Play и приложение в Play Console, товары (dia50, dia130, dia350, dia800).
//  2. Сервисный аккаунт Google с доступом к Play Developer API; его JSON-ключ -> `supabase secrets set GOOGLE_SA_KEY=...`.
//  3. Таблица purchases (token уникален) и функция начисления алмазов на сервере.
//  4. Подтверждение покупки (acknowledge) в течение 3 дней, иначе Google вернёт деньги.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PACKS: Record<string, number> = { dia50: 50, dia130: 130, dia350: 350, dia800: 800 }; // должно совпадать с PACKS в src/config.js

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const auth = req.headers.get('Authorization') ?? '';
  const supa = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await supa.auth.getUser();
  if (!u?.user) return new Response('auth', { status: 401 });

  const { packId, purchaseToken } = await req.json().catch(() => ({}));
  if (!(packId in PACKS) || typeof purchaseToken !== 'string' || purchaseToken.length < 20) return new Response('bad request', { status: 400 });

  // TODO: 1) получить access token сервисного аккаунта; 2) GET purchases.products/{packId}/tokens/{purchaseToken} в Play Developer API;
  //       3) убедиться, что purchaseState = 0 (оплачено) и obfuscatedExternalAccountId = id игрока; 4) записать токен в purchases
  //       (повтор того же токена = отказ); 5) начислить PACKS[packId] алмазов в серверную запись игрока; 6) acknowledge.
  return new Response(JSON.stringify({ ok: false, reason: 'not_configured' }), { status: 501, headers: { 'Content-Type': 'application/json' } });
});
