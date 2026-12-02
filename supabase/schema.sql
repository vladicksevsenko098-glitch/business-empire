-- Облачные сохранения «Бизнес-империи». Выполнить один раз: Supabase → SQL Editor → New query → Run.
create table if not exists public.saves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data text not null check (length(data) < 200000),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.saves enable row level security;

-- Каждый игрок видит и меняет только свою строку.
create policy "saves_select_own" on public.saves for select to authenticated using (user_id = (select auth.uid()));
create policy "saves_insert_own" on public.saves for insert to authenticated with check (user_id = (select auth.uid()));
create policy "saves_update_own" on public.saves for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Удаление строки клиентом не разрешено.

-- Учёт проверенных покупок Google Play (пишет только серверная функция verify-purchase; клиент таблицу не видит).
create table if not exists public.purchases (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  pack_id text not null,
  order_id text not null default '',
  created_at timestamptz not null default now()
);
alter table public.purchases enable row level security;
-- Политик нет намеренно: доступ только у сервисного ключа внутри Edge Function.
