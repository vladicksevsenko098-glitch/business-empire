// Серверная проверка покупки Google Play. Приложение присылает purchaseToken; сервер сам спрашивает у Google, оплачен ли он,
// записывает токен (один токен = одна покупка) и только потом отвечает {ok:true}. Начисляет алмазы клиент, но только по этому ответу.
// Секреты (хранятся в Supabase → Edge Functions → Secrets, в игру не попадают):
//   GOOGLE_SA_KEY    — JSON-ключ сервисного аккаунта Google целиком
//   ANDROID_PACKAGE  — io.github.vladicksevsenko098_glitch.businessempire
// SUPABASE_URL, SUPABASE_ANON_KEY и SUPABASE_SERVICE_ROLE_KEY Supabase подставляет сам.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PACKS: Record<string, number> = { dia50: 50, dia130: 130, dia350: 350, dia800: 800 }; // совпадает с PACKS в src/config.js
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: cors });
const b64url = (b: ArrayBuffer | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function googleToken(): Promise<string> {
  const key = JSON.parse(Deno.env.get('GOOGLE_SA_KEY') ?? '{}');
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 }));
  const pem = String(key.private_key).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(head + '.' + claim));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + b64url(sig) }) });
  const j = await r.json(); if (!j.access_token) throw new Error('google_auth');
  return j.access_token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { ok: false, reason: 'method' });
  const auth = req.headers.get('Authorization') ?? '';
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await asUser.auth.getUser();
  if (!u?.user) return reply(401, { ok: false, reason: 'auth' });

  const { packId, purchaseToken } = await req.json().catch(() => ({}));
  if (!(typeof packId === 'string' && packId in PACKS) || typeof purchaseToken !== 'string' || purchaseToken.length < 20 || purchaseToken.length > 4000) return reply(400, { ok: false, reason: 'bad_request' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: seen } = await admin.from('purchases').select('user_id').eq('token', purchaseToken).maybeSingle();
  if (seen) return seen.user_id === u.user.id ? reply(200, { ok: true, already: true }) : reply(409, { ok: false, reason: 'token_used' });

  let order = '';
  try {
    const pkg = Deno.env.get('ANDROID_PACKAGE')!;
    const r = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/products/${packId}/tokens/${encodeURIComponent(purchaseToken)}`, { headers: { Authorization: 'Bearer ' + (await googleToken()) } });
    if (!r.ok) return reply(402, { ok: false, reason: 'google_rejected' });
    const p = await r.json();
    if (p.purchaseState !== 0) return reply(402, { ok: false, reason: 'not_paid' }); // 0 = оплачено, 1 = отменено, 2 = в ожидании
    order = String(p.orderId ?? '');
  } catch (_e) { return reply(502, { ok: false, reason: 'google_unreachable' }); }

  const { error } = await admin.from('purchases').insert({ token: purchaseToken, user_id: u.user.id, pack_id: packId, order_id: order });
  if (error) return reply(500, { ok: false, reason: 'store_failed' });
  return reply(200, { ok: true });
});
