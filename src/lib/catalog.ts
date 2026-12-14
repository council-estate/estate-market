import type {
  AppEntry,
  AuthUserProfile,
  RawCatalogEntry,
  SupabaseRepoRow,
} from '../types';
import { parseReleaseBodyMeta, splitCategoryPrefix, stripVersionFromTitle } from './format';
import { fetchLatestRelease } from './github';
import { createEmptyDownloads, normalizeDownloads } from './platforms';
import { fetchDevBadges, fetchSupabaseRepos, updateRepoCachedRelease } from './supabase';

const SUPABASE_CACHE_MAX_AGE_MS = 15 * 60 * 1000; // 15 min before refreshing from GitHub API

export interface CatalogLoadResult {
  apps: AppEntry[];
  supabaseRepos: SupabaseRepoRow[];
  warnings: string[];
}

export async function fetchStaticCatalog(): Promise<AppEntry[]> {
  const res = await fetch('./catalog.json', { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Не удалось загрузить catalog.json (HTTP ${res.status})`);
  }
  const raw = (await res.json()) as RawCatalogEntry[];
  if (!Array.isArray(raw)) return [];

  return raw.map((item) => {
    const parsedBody = parseReleaseBodyMeta(item.notes || '');
    const split = splitCategoryPrefix(item.tagline || parsedBody.description || '');
    return {
      id: item.id,
      name: stripVersionFromTitle(item.name || item.id, item.id),
      tagline: split.tagline,
      category: item.category || parsedBody.category || split.category || undefined,
      version: item.version,
      published_at: item.published_at,
      source: item.source || 'official',
      repo_full_name: item.repo_full_name,
      release_url: item.release_url,
      author: {
        username: item.author?.username || 'unknown',
        display_name: item.author?.display_name || item.author?.username || 'unknown',
        avatar_url:
          item.author?.avatar_url ||
          `https://github.com/${encodeURIComponent(item.author?.username || 'ghost')}.png`,
        profile_url:
          item.author?.profile_url ||
          `https://github.com/${encodeURIComponent(item.author?.username || '')}`,
      },
      notes: parsedBody.notes,
      downloads: normalizeDownloads(item.downloads),
    };
  });
}

async function resolveSupabaseRepoToApp(
  row: SupabaseRepoRow,
  user: AuthUserProfile | null,
  forceRefresh: boolean
): Promise<AppEntry> {
  const repoShortName = row.repo_full_name.split('/')[1] || row.repo_full_name;
  const appId = `gh-${row.repo_full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const isOwner = user?.id === row.user_id;

  const base: Omit<AppEntry, 'version' | 'published_at' | 'notes' | 'downloads'> = {
    id: appId,
    name: stripVersionFromTitle(row.custom_title || repoShortName, repoShortName),
    tagline: row.tagline || `Репозиторий ${row.repo_full_name}`,
    category: row.is_public ? 'Сообщество' : 'Личная полка',
    source: row.is_public ? 'community' : 'personal',
    repo_full_name: row.repo_full_name,
    release_url: `https://github.com/${row.repo_full_name}/releases`,
    repo_record_id: row.id,
    is_public: row.is_public,
    raw_tagline: row.tagline,
    author: {
      username: row.dev_username,
      display_name: row.dev_display_name || row.dev_username,
      avatar_url: row.dev_avatar_url,
      profile_url: `https://github.com/${encodeURIComponent(row.dev_username)}`,
    },
  };

  const buildFromRelease = (rel: NonNullable<SupabaseRepoRow['cached_release']>): AppEntry => {
    const parsedBody = parseReleaseBodyMeta(rel.notes || '');
    const split = splitCategoryPrefix(row.tagline || rel.description || parsedBody.description || '');
    return {
      ...base,
      tagline: split.tagline,
      category: rel.category || parsedBody.category || split.category || base.category,
      version: rel.version,
      published_at: rel.published_at,
      release_url: rel.release_url || base.release_url,
      notes: parsedBody.notes,
      downloads: normalizeDownloads(rel.downloads),
    };
  };

  // Prefer fresh cached release from Supabase to protect guest GitHub API rate limits
  const cached = row.cached_release;
  const cacheFresh =
    cached &&
    cached.fetched_at &&
    Date.now() - Date.parse(cached.fetched_at) < SUPABASE_CACHE_MAX_AGE_MS;

  if (cached && !forceRefresh && (cacheFresh || !user?.providerToken)) {
    return buildFromRelease(cached);
  }

  try {
    const fresh = await fetchLatestRelease(
      row.repo_full_name,
      user?.providerToken,
      forceRefresh
    );
    if (isOwner) {
      void updateRepoCachedRelease(row.id, fresh);
    }
    return buildFromRelease(fresh);
  } catch (err) {
    if (cached) {
      return buildFromRelease(cached);
    }
    return {
      ...base,
      version: 'n/a',
      published_at: row.created_at,
      notes: '',
      downloads: createEmptyDownloads(),
      fetch_error: err instanceof Error ? err.message : 'Ошибка загрузки релиза',
    };
  }
}

export async function loadFullCatalog(
  user: AuthUserProfile | null,
  forceRefresh = false
): Promise<CatalogLoadResult> {
  const warnings: string[] = [];

  const [staticAppsResult, supabaseRows, devBadges] = await Promise.all([
    fetchStaticCatalog().catch((err: unknown) => {
      warnings.push(err instanceof Error ? err.message : 'Ошибка загрузки catalog.json');
      return [] as AppEntry[];
    }),
    fetchSupabaseRepos(),
    fetchDevBadges(),
  ]);

  const resolvedCommunity = await Promise.all(
    supabaseRows.map((row) => resolveSupabaseRepoToApp(row, user, forceRefresh))
  );

  // Deduplicate if a repo is both in catalog.json and Supabase (prefer user's own personal/community record if owner)
  const byId = new Map<string, AppEntry>();
  for (const app of staticAppsResult) {
    byId.set(app.id, app);
  }
  for (const app of resolvedCommunity) {
    if (!byId.has(app.id)) {
      byId.set(app.id, app);
    }
  }

  const apps = Array.from(byId.values())
    .map((app) => {
      const badge = devBadges[app.author.username.toLowerCase()];
      return badge ? { ...app, author_badge: badge } : app;
    })
    .sort((a, b) => {
      const ta = Date.parse(a.published_at) || 0;
      const tb = Date.parse(b.published_at) || 0;
      return tb - ta;
    });

  return {
    apps,
    supabaseRepos: supabaseRows,
    warnings,
  };
}
