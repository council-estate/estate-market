-- Estate Market: схема базы данных Supabase (PostgreSQL + RLS)
-- Скопируйте весь этот файл и выполните в Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.repos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repo_full_name text not null,
  custom_title text,
  tagline text,
  is_public boolean not null default true,
  dev_username text not null,
  dev_display_name text not null,
  dev_avatar_url text not null,
  cached_release jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, repo_full_name)
);

-- Если таблица уже существовала без cached_release — добавим колонку безопасно
alter table public.repos
  add column if not exists cached_release jsonb;

create index if not exists idx_repos_public_created
  on public.repos (is_public, created_at desc);

alter table public.repos enable row level security;

-- Удаляем старые политики при повторном запуске скрипта
drop policy if exists "Read public or own repos" on public.repos;
drop policy if exists "Insert own repos" on public.repos;
drop policy if exists "Update own repos" on public.repos;
drop policy if exists "Delete own repos" on public.repos;

-- Все (включая гостей без логина) читают публичные записи; владелец также видит свою личную полку
create policy "Read public or own repos"
  on public.repos for select
  using (is_public = true or auth.uid() = user_id);

-- Авторизованные пользователи добавляют только записи со своим user_id
create policy "Insert own repos"
  on public.repos for insert
  with check (auth.uid() = user_id);

-- Обновлять и удалять можно только свои записи
create policy "Update own repos"
  on public.repos for update
  using (auth.uid() = user_id);

create policy "Delete own repos"
  on public.repos for delete
  using (auth.uid() = user_id);
