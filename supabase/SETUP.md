# Подключение Supabase за 5 минут (для Estate Market)

Supabase бесплатен (Free Tier) и нужен только для двух вещей:
1. Входа друзей через кнопку **«Войти через GitHub»**.
2. Хранения списка их подключённых репозиториев (и кэша релизов).

> Пока Supabase не подключён, магазин всё равно полностью работает — берёт релизы из `public/catalog.json` (а друзей можно временно прописать в `repos.json`).

---

## Шаг 1. Создать проект в Supabase
1. Зайдите на [supabase.com](https://supabase.com/) и нажмите **Start your project** → войдите через свой GitHub.
2. Нажмите **New project**:
   - **Name:** `estate-market`
   - **Database Password:** любой надёжный пароль (сохраните себе, для сайта он не понадобится).
   - **Region:** ближайший к вам (например, `Frankfurt (eu-central-1)`).
3. Подождите ~1 минуту, пока база поднимется.

## Шаг 2. Создать таблицу `repos`
1. В левом меню Supabase откройте **SQL Editor** → **New query**.
2. Скопируйте всё содержимое файла [`supabase/schema.sql`](./schema.sql) и вставьте в редактор.
3. Нажмите **Run** (справа внизу). Должно появиться `Success. No rows returned`.

## Шаг 3. Включить вход через GitHub (OAuth)
1. В Supabase откройте **Authentication** → **Providers** → выберите **GitHub** → включите переключатель **Enable Sign in with GitHub**.
2. Там же скопируйте строку **Callback URL (for OAuth)** — она выглядит примерно так:
   `https://<ваш-id>.supabase.co/auth/v1/callback`
3. В новой вкладке откройте GitHub: **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**:
   - **Application name:** `Estate Market`
   - **Homepage URL:** `https://council-estate.github.io/estate-market/`
   - **Authorization callback URL:** вставьте скопированный Callback URL из Supabase.
4. Нажмите **Register application**, затем **Generate a new client secret**.
5. Скопируйте **Client ID** и **Client Secret** в настройки GitHub-провайдера в Supabase и нажмите **Save**.
6. В Supabase откройте **Authentication** → **URL Configuration**:
   - **Site URL:** `https://council-estate.github.io/estate-market/`
   - **Redirect URLs:** добавьте:
     - `https://council-estate.github.io/estate-market/**`
     - `http://localhost:5173/**` (для локальной разработки)

## Шаг 4. Прописать 2 ключа в проект и GitHub Actions
1. В Supabase откройте **Project Settings** → **API**:
   - Скопируйте **Project URL** (`https://....supabase.co`).
   - Скопируйте **anon public** ключ.
2. **Для локального запуска:** создайте файл `.env.local` в корне проекта (по образцу `.env.example`):
   ```env
   VITE_SUPABASE_URL=https://ваш-проект.supabase.co
   VITE_SUPABASE_ANON_KEY=ваш-anon-ключ
   ```
3. **Для GitHub Pages:** в репозитории на GitHub откройте **Settings** → **Secrets and variables** → **Actions** → **New repository secret** и добавьте:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - *(Опционально для авто-обновления кэша релизов и «пробуждения» бесплатного Supabase)*: `SUPABASE_SERVICE_ROLE_KEY` (из того же раздела API в Supabase — ключ `service_role`).

Готово! После следующего пуша в `main` GitHub Pages соберёт сайт с рабочим входом через GitHub.
