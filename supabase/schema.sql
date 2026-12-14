-- Estate Market: схема базы данных Supabase (PostgreSQL + RLS + Whitelist)
-- Скопируйте весь этот файл и выполните в Supabase Dashboard -> SQL Editor -> New query -> Run

-- 1. Белый список разрешённых разработчиков (добавлять друзей и менять бейджи можно в Table Editor -> allowed_devs)
create table if not exists public.allowed_devs (
  github_username text primary key,
  badge text not null default 'УЧАСТНИК',
  badge_style text not null default 'cyan' check (badge_style in ('green', 'cyan', 'amber')),
  note text,
  added_at timestamptz not null default now()
);

-- Безопасное добавление колонок, если таблица уже была создана ранее
alter table public.allowed_devs
  add column if not exists badge text not null default 'УЧАСТНИК';

alter table public.allowed_devs
  add column if not exists badge_style text not null default 'cyan';

alter table public.allowed_devs enable row level security;

-- Добавляем владельца магазина в белый список (ники друзей добавляйте сюда же в нижнем регистре)
insert into public.allowed_devs (github_username, badge, badge_style, note)
values ('council-estate', 'ОСНОВНОЙ', 'green', 'Владелец архива')
on conflict (github_username) do update
set badge = excluded.badge,
    badge_style = excluded.badge_style;

-- Публичная RPC-функция: отдаёт фронтенду только ник + бейдж (приватная колонка note не светится)
create or replace function public.get_dev_badges()
returns table (
  github_username text,
  badge text,
  badge_style text
)
language sql
stable
security definer
set search_path = public
as $$
  select lower(github_username), badge, badge_style
  from public.allowed_devs;
$$;

-- Вспомогательные функции для RLS
create or replace function public.current_github_username()
returns text
language sql
stable
as $$
  select lower(
    coalesce(
      auth.jwt() -> 'user_metadata' ->> 'user_name',
      auth.jwt() -> 'user_metadata' ->> 'preferred_username',
      ''
    )
  );
$$;

create or replace function public.is_allowed_dev()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.allowed_devs
    where lower(github_username) = public.current_github_username()
  );
$$;

-- 2. Основная таблица подключённых репозиториев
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

alter table public.repos
  add column if not exists cached_release jsonb;

create index if not exists idx_repos_public_created
  on public.repos (is_public, created_at desc);

alter table public.repos enable row level security;

-- Явные права API
grant usage on schema public to anon, authenticated;
grant select on table public.repos to anon;
grant select, insert, update, delete on table public.repos to authenticated;
grant execute on function public.current_github_username() to anon, authenticated;
grant execute on function public.is_allowed_dev() to anon, authenticated;
grant execute on function public.get_dev_badges() to anon, authenticated;

-- Политики доступа (RLS)
drop policy if exists "Read public or own repos" on public.repos;
drop policy if exists "Insert own repos" on public.repos;
drop policy if exists "Update own repos" on public.repos;
drop policy if exists "Delete own repos" on public.repos;

-- Гости читают только публичные записи из каталога; владелец видит и свою личную полку
create policy "Read public or own repos"
  on public.repos for select
  using (is_public = true or auth.uid() = user_id);

-- Добавлять могут ТОЛЬКО участники из белого списка allowed_devs и ТОЛЬКО свои репозитории
create policy "Insert own repos"
  on public.repos for insert
  with check (
    auth.uid() = user_id
    and public.is_allowed_dev()
    and lower(dev_username) = public.current_github_username()
    and lower(split_part(repo_full_name, '/', 1)) = public.current_github_username()
  );

-- Обновлять могут только свои записи участники из белого списка
create policy "Update own repos"
  on public.repos for update
  using (auth.uid() = user_id and public.is_allowed_dev())
  with check (
    auth.uid() = user_id
    and public.is_allowed_dev()
    and lower(dev_username) = public.current_github_username()
    and lower(split_part(repo_full_name, '/', 1)) = public.current_github_username()
  );

-- Удалять можно только свои записи
create policy "Delete own repos"
  on public.repos for delete
  using (auth.uid() = user_id);

-- 3. Auth Hook "Before User Created": запрещает даже регистрацию/логин людей не из allowed_devs
-- Включается в Supabase Dashboard -> Authentication -> Hooks -> Before User Created -> public.hook_restrict_signup
create or replace function public.hook_restrict_signup(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  gh_username text;
  is_allowed boolean;
begin
  gh_username := lower(
    coalesce(
      event -> 'user' -> 'user_metadata' ->> 'user_name',
      event -> 'user' -> 'user_metadata' ->> 'preferred_username',
      event -> 'user' -> 'user_metadata' ->> 'login',
      ''
    )
  );

  select exists (
    select 1
    from public.allowed_devs
    where lower(github_username) = gh_username
  ) into is_allowed;

  if not is_allowed then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Доступ разрешён только участникам из белого списка.'
      )
    );
  end if;

  return '{}'::jsonb;
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant select on table public.allowed_devs to supabase_auth_admin;
grant execute on function public.hook_restrict_signup(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_restrict_signup(jsonb) from authenticated, anon, public;
