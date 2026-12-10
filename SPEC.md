# Project Specification: Indie Cross-Platform App Store (PWA)

## 1. Overview & Core Concept
Build a lightweight, serverless, cross-platform indie app store distributed as a **Progressive Web App (PWA)** hosted on **GitHub Pages**.
The store distributes self-hosted applications for **Android**, **Windows**, and **Linux** by pulling release binaries directly from GitHub Releases CDN (`release-assets.githubusercontent.com`).

### Key User Flows
1. **Guest Mode (Zero-Friction, No Auth Required):**
   - Any visitor can browse the catalog, filter by OS or developer, view changelogs, and download binaries directly without logging in.
   - Displays both the store owner's curated apps (from static `catalog.json`) and community-submitted public repositories (from Supabase).
2. **Authenticated Developer Mode (GitHub OAuth via Supabase):**
   - Users log in with their GitHub account.
   - Authenticated users can attach their own GitHub repositories (`owner/repo` or selected from `/user/repos`) to the store.
   - Users choose visibility per repository: **Public** (visible to all guests in the main catalog) or **Personal Shelf** (visible only to the authenticated owner).
3. **Developer Attribution:**
   - Every application card and detail modal clearly displays the **developer's avatar, display name / `@username`, and GitHub profile link**.
   - Clicking a developer's badge filters the store to show all apps by that author (`?dev=<username>`).

---

## 2. Tech Stack & Architecture Constraints
- **Zero VPS / Zero Paid Backend:** 100% static frontend deployed to GitHub Pages.
- **Frontend Stack:** Vite + Vanilla TypeScript + Tailwind CSS (keep bundle small, fast cold start, zero heavy framework overhead).
- **Auth & Database:** Supabase Free Tier (GitHub OAuth + PostgreSQL with Row-Level Security).
- **CI/CD & Data Aggregation:** GitHub Actions (rebuilding `catalog.json` from GitHub Releases).
- **Client-Side Libraries:**
  - `@supabase/supabase-js` (Auth & DB)
  - `marked` + `dompurify` (Safe Markdown rendering for GitHub Release notes)
  - `qrcode` (Client-side QR generation for Desktop-to-Android APK handoff)

---

## 3. Data Sources & Binary Resolution

### A. Store Owner's Apps (`public/catalog.json`)
- Source code lives in private repositories; CI pushes compiled binaries to the public store repository's **GitHub Releases** using tagged prefixes (`<app-slug>-v<semver>`, e.g., `myapp-v1.0.4`).
- A GitHub Action in the store repo listens to `repository_dispatch` (`update-catalog`) and generates `catalog.json`.
- Schema for `catalog.json`:
```json
[
  {
    "id": "myapp",
    "name": "My App",
    "tagline": "Short one-line description",
    "version": "v1.0.4",
    "published_at": "2026-12-10T12:00:00Z",
    "author": {
      "username": "dev_login",
      "display_name": "Dev Name",
      "avatar_url": "[https://avatars.githubusercontent.com/u/123456?v=4](https://avatars.githubusercontent.com/u/123456?v=4)",
      "profile_url": "[https://github.com/dev_login](https://github.com/dev_login)"
    },
    "notes": "## What's New\n- Fixed bug\n- Added feature",
    "downloads": {
      "android": {
        "url": "[https://github.com/.../myapp-android.apk](https://github.com/.../myapp-android.apk)",
        "filename": "myapp-android.apk",
        "size": 18432000,
        "download_count": 42,
        "sha256": "optional_hash_if_checksum_file_present"
      },
      "windows": null,
      "linux": null
    }
  }
]
```

### B. User-Submitted Repositories (Supabase + GitHub REST API)
- Supabase stores repository pointers (`owner/repo`, `is_public`, cached developer metadata).
- Frontend fetches `/repos/{owner}/{repo}/releases/latest` from `api.github.com` (CORS-enabled).
- If the user is logged in, pass `Authorization: Bearer <provider_token>` (from Supabase session) to raise GitHub API rate limits from 60/hr to 5,000/hr.
- Cache fetched GitHub release responses in `sessionStorage` with a 5-minute TTL to prevent rate-limit exhaustion for guests.

### C. Asset Naming Convention (Platform Parser)
Parse release assets automatically by filename suffix (case-insensitive):
- **Android:** `.apk`
- **Windows:** `.exe`, `.msi`
- **Linux:** `.appimage`, `.deb`
- **Checksums (Optional):** If an asset named `checksums.txt` or `*.sha256` exists in the release, parse it to attach SHA-256 hashes to matching binaries.

---

## 4. Supabase Setup (Auth & Database)

### Authentication
- Enable **GitHub Provider** in Supabase Auth.
- Request minimal scopes: `read:user` (add `repo` scope only if user explicitly opts to browse their private repo list during repo attachment; note that downloadable binaries must still reside in a public release repo so direct download URLs work without auth headers).
- Extract and display logged-in user info from `session.user.user_metadata`:
  - `user_name` (GitHub handle)
  - `full_name` (Display name, fallback to `user_name`)
  - `avatar_url`

### Database Migration (`repos` table)
```sql
create table public.repos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repo_full_name text not null,
  custom_title text,
  tagline text,
  is_public boolean not null default true,
  dev_username text not null,
  dev_display_name text not null,
  dev_avatar_url text not null,
  created_at timestamptz not null default now(),
  unique (user_id, repo_full_name)
);

alter table public.repos enable row level security;

-- Anyone (including guests) can read public repos; owners can read their own private ones
create policy "Read public or own repos"
  on public.repos for select
  using (is_public = true or auth.uid() = user_id);

-- Only authenticated users can insert their own repos
create policy "Insert own repos"
  on public.repos for insert
  with check (auth.uid() = user_id);

-- Only owners can update/delete their repos
create policy "Update own repos"
  on public.repos for update
  using (auth.uid() = user_id);

create policy "Delete own repos"
  on public.repos for delete
  using (auth.uid() = user_id);
```

---

## 5. Signature Features ("Фишки")

1. **Smart OS & Architecture Detection:**
   - Detect client OS on load via `navigator.userAgentData?.platform` with fallback to `navigator.userAgent` (`Android`, `Windows`, `Linux`).
   - Automatically highlight the matching OS filter pill and make the primary CTA button on every card download the native binary for the user's current OS (e.g., `Скачать APK · 18.4 MB`), with a secondary dropdown/pills for other supported platforms.
2. **Local Update Tracker (`localStorage`):**
   - When a user clicks Download on any app, record `{ [appId]: { version: tag, downloadedAt: timestamp } }` in `localStorage`.
   - On subsequent visits, compare stored `version` against the latest release tag. If newer, display a prominent **"Доступно обновление (v1.0 → v1.1)"** badge and move updatable apps to a dedicated "Обновления" filter/section.
3. **Desktop-to-Phone QR Handoff:**
   - When browsing on a desktop OS (`Windows` / `Linux`), show a **QR icon** next to Android `.apk` downloads.
   - Clicking it opens a clean popover with a client-side generated QR code pointing directly to the `.apk` `browser_download_url` so the user can scan with their phone camera and install immediately.
4. **Release Transparency & Verification Drawer:**
   - Clicking an app card opens a slide-over drawer/modal showing:
     - Full rendered Markdown changelog (`marked` + `DOMPurify`).
     - Release publication date (relative time, e.g., "2 дня назад"), file size, and total GitHub download counter (`download_count`).
     - Copyable **SHA-256 checksum** badge (if available in release assets).
5. **Developer Spotlight & Deep Linking:**
   - Every card shows `[Avatar] Dev Name (@handle)` linked to their GitHub profile plus an in-app filter trigger.
   - Support URL query parameters (`?app=<id>`, `?dev=<username>`, `?os=android|windows|linux`) and a "Поделиться" button using `navigator.share` (with clipboard fallback).
6. **PWA + Telegram Mini App (TMA) Dual Mode:**
   - Full `manifest.json` + Service Worker (`sw.js` with network-first for `catalog.json` and cache-first for static assets) so the store installs as a native window on Windows, Linux, and Android.
   - Load `https://telegram.org/js/telegram-web-app.js` conditionally: if `window.Telegram?.WebApp?.initData` is present, sync theme CSS variables (`--tg-theme-*`) and wire Telegram's native `BackButton` to close modals/drawers.

---

## 6. UI/UX Guidelines
- **Theme:** Clean, high-contrast dark mode by default with a light mode toggle (persisted in `localStorage`).
- **Header:** Store logo, live search input (filters by app name, tagline, or developer name), OS filter chips (`Все`, `Android`, `Windows`, `Linux`, `Обновления`), and GitHub Auth widget (shows "Войти через GitHub" for guests; shows user's GitHub avatar, name, "+ Добавить репо" button, and logout when signed in).
- **App Card Layout:**
  - Top row: App title, latest version pill (`v1.0.4`), update badge (if applicable), and OS availability icons.
  - Middle: Tagline + clickable Developer Badge (avatar + developer name).
  - Bottom: Primary OS-matched download CTA button + QR button (for APK on desktop) + "Подробнее" button for changelog/checksums.
- **"Add Repository" Modal (Auth Required):**
  - Input field for `owner/repo` (or quick-pick dropdown populated from user's public GitHub repos).
  - Live validation preview: fetches `/releases/latest`, confirms valid `.apk`/`.exe`/`.AppImage`/`.deb` assets exist, displays detected developer name/avatar, and lets user toggle `Public` vs `Personal Shelf` before saving to Supabase.

---

## 7. GitHub Actions Workflow (Store Catalog Builder)
Include `.github/workflows/build-catalog.yml` in the store repository to keep `public/catalog.json` updated automatically whenever a private source repo pushes binaries to this repo's Releases:

```yaml
name: Rebuild Store Catalog

on:
  repository_dispatch:
    types: [update-catalog]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Generate public/catalog.json from GitHub Releases
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          python3 - << 'EOF'
          import json, os, subprocess, urllib.request

          repo = os.environ["GITHUB_REPOSITORY"]
          raw = subprocess.check_output(["gh", "api", f"repos/{repo}/releases", "--paginate"])
          releases = json.loads(raw)

          apps = {}
          for rel in releases:
              if rel.get("draft") or "-" not in rel["tag_name"]:
                  continue
              slug, version = rel["tag_name"].split("-", 1)
              if slug in apps:
                  continue

              checksums = {}
              for a in rel["assets"]:
                  if a["name"].lower().endswith(".sha256") or a["name"].lower() == "checksums.txt":
                      try:
                          txt = urllib.request.urlopen(a["browser_download_url"]).read().decode("utf-8", errors="ignore")
                          for line in txt.splitlines():
                              parts = line.strip().split()
                              if len(parts) >= 2:
                                  checksums[parts[-1].lstrip("*")] = parts[0]
                      except Exception:
                          pass

              assets = {"android": None, "windows": None, "linux": None}
              for a in rel["assets"]:
                  name = a["name"].lower()
                  entry = {
                      "url": a["browser_download_url"],
                      "filename": a["name"],
                      "size": a["size"],
                      "download_count": a["download_count"],
                      "sha256": checksums.get(a["name"]),
                  }
                  if name.endswith(".apk"):
                      assets["android"] = entry
                  elif name.endswith((".exe", ".msi")):
                      assets["windows"] = entry
                  elif name.endswith((".appimage", ".deb")):
                      assets["linux"] = entry

              author = rel.get("author", {})
              apps[slug] = {
                  "id": slug,
                  "name": rel["name"] or slug,
                  "tagline": "",
                  "version": version,
                  "published_at": rel["published_at"],
                  "author": {
                      "username": author.get("login", ""),
                      "display_name": author.get("login", ""),
                      "avatar_url": author.get("avatar_url", ""),
                      "profile_url": author.get("html_url", ""),
                  },
                  "notes": rel.get("body") or "",
                  "downloads": assets,
              }

          os.makedirs("public", exist_ok=True)
          with open("public/catalog.json", "w", encoding="utf-8") as f:
              json.dump(list(apps.values()), f, ensure_ascii=False, indent=2)
          EOF

      - name: Commit updated catalog
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add public/catalog.json
          git diff --staged --quiet || (git commit -m "chore: update catalog.json" && git push)
```

---

## 8. Implementation Plan for Agent
Execute sequentially and verify build cleanliness at each step:
1. **Scaffold & PWA Setup:** Initialize Vite + TypeScript + Tailwind project configured for GitHub Pages (`base: './'`), create `manifest.json`, icons, `sw.js`, and sample `public/catalog.json`.
2. **Core Catalog & OS Engine:** Implement `catalog.json` loader, OS detector (`Android`/`Windows`/`Linux`), search/filter bar, developer attribution badges, and app cards.
3. **Detail Drawer & Extra Features:** Add Markdown changelog drawer (`marked` + `DOMPurify`), `localStorage` update tracker, desktop-to-Android QR code modal (`qrcode`), SHA-256 copy badges, deep linking, and Telegram Mini App theme/BackButton hooks.
4. **Supabase Auth & Community Repos:** Integrate `@supabase/supabase-js` with `.env.example` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), GitHub OAuth login/logout, developer profile header badge, and the "Add Repository" modal with live GitHub release validation.
5. **CI/CD Workflows:** Add `.github/workflows/deploy-pages.yml` (Vite build & deploy to GitHub Pages) and `.github/workflows/build-catalog.yml`.