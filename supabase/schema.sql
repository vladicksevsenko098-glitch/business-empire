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
