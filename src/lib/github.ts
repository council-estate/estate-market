import type { CachedReleasePayload, PlatformId, ReleaseAsset } from '../types';
import { parseReleaseBodyMeta } from './format';
import { createEmptyDownloads, matchAssetPlatform } from './platforms';

const RELEASE_CACHE_PREFIX = 'em_gh_rel_v1:';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface GitHubUserRepoSummary {
  full_name: string;
  name: string;
  description: string | null;
  private: boolean;
  html_url: string;
  updated_at: string;
  owner: {
    login: string;
    avatar_url: string;
    html_url: string;
  };
}

export interface GitHubReleaseInspection {
  repoFullName: string;
  repoName: string;
  repoDescription: string;
  ownerLogin: string;
  ownerAvatarUrl: string;
  ownerProfileUrl: string;
  isPrivate: boolean;
  release: CachedReleasePayload;
  assetCount: number;
}

interface GitHubApiRelease {
  tag_name: string;
  name: string | null;
  body: string | null;
  published_at: string;
  html_url: string;
  assets: Array<{
    name: string;
    browser_download_url: string;
    size: number;
    download_count: number;
    digest?: string | null;
  }>;
}

interface SessionCacheEntry {
  cachedAt: number;
  payload: CachedReleasePayload;
}

function buildHeaders(providerToken?: string | null): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (providerToken) {
    headers.Authorization = `Bearer ${providerToken}`;
  }
  return headers;
}

function readCachedRelease(repoFullName: string): CachedReleasePayload | null {
  try {
    const raw = sessionStorage.getItem(RELEASE_CACHE_PREFIX + repoFullName.toLowerCase());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionCacheEntry;
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) {
      sessionStorage.removeItem(RELEASE_CACHE_PREFIX + repoFullName.toLowerCase());
      return null;
    }
    return parsed.payload;
  } catch {
    return null;
  }
}

function writeCachedRelease(repoFullName: string, payload: CachedReleasePayload): void {
  try {
    const entry: SessionCacheEntry = { cachedAt: Date.now(), payload };
    sessionStorage.setItem(RELEASE_CACHE_PREFIX + repoFullName.toLowerCase(), JSON.stringify(entry));
  } catch {
    // ignore storage quota
  }
}

export function clearReleaseCache(repoFullName?: string): void {
  try {
    if (repoFullName) {
      sessionStorage.removeItem(RELEASE_CACHE_PREFIX + repoFullName.toLowerCase());
      return;
    }
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(RELEASE_CACHE_PREFIX)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore
  }
}

export function parseReleaseAssets(
  assets: GitHubApiRelease['assets']
): { downloads: Record<PlatformId, ReleaseAsset[]>; count: number } {
  const downloads = createEmptyDownloads();
  let count = 0;

  for (const a of assets || []) {
    const platform = matchAssetPlatform(a.name);
    if (!platform) continue;
    let sha256: string | null = null;
    if (a.digest && a.digest.toLowerCase().startsWith('sha256:')) {
      sha256 = a.digest.slice(7).trim().toLowerCase();
    }
    downloads[platform].push({
      url: a.browser_download_url,
      filename: a.name,
      size: a.size,
      download_count: a.download_count,
      sha256,
    });
    count++;
  }

  return { downloads, count };
}

export async function fetchLatestRelease(
  repoFullName: string,
  providerToken?: string | null,
  bypassCache = false
): Promise<CachedReleasePayload> {
  if (!bypassCache) {
    const cached = readCachedRelease(repoFullName);
    if (cached) return cached;
  }

  const res = await fetch(`https://api.github.com/repos/${repoFullName}/releases/latest`, {
    headers: buildHeaders(providerToken),
  });

  if (res.status === 404) {
    throw new Error('В репозитории не найдено опубликованных релизов (Releases).');
  }
  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw new Error('Исчерпан лимит запросов GitHub API. Войдите через GitHub или попробуйте позже.');
    }
    throw new Error('Нет доступа к релизам этого репозитория.');
  }
  if (!res.ok) {
    throw new Error(`Ошибка GitHub API (${res.status})`);
  }

  const data = (await res.json()) as GitHubApiRelease;
  const { downloads } = parseReleaseAssets(data.assets);
  const parsedBody = parseReleaseBodyMeta(data.body || '');

  let notes = parsedBody.notes;
  if (!notes && data.tag_name) {
    try {
      const commitRes = await fetch(
        `https://api.github.com/repos/${repoFullName}/commits/${encodeURIComponent(data.tag_name)}`,
        { headers: buildHeaders(providerToken) }
      );
      if (commitRes.ok) {
        const commitData = (await commitRes.json()) as { commit?: { message?: string } };
        notes = (commitData.commit?.message || '').trim();
      }
    } catch {
      // ignore commit fallback errors
    }
  }

  const payload: CachedReleasePayload = {
    version: data.tag_name,
    published_at: data.published_at,
    release_url: data.html_url,
    description: parsedBody.description,
    category: parsedBody.category,
    notes,
    downloads,
    fetched_at: new Date().toISOString(),
  };

  writeCachedRelease(repoFullName, payload);
  return payload;
}

export async function fetchOwnedPublicRepos(
  username: string,
  providerToken?: string | null
): Promise<GitHubUserRepoSummary[]> {
  const url = providerToken
    ? 'https://api.github.com/user/repos?affiliation=owner&visibility=public&sort=updated&per_page=50'
    : `https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&sort=updated&per_page=50`;

  const res = await fetch(url, {
    headers: buildHeaders(providerToken),
  });

  if (!res.ok) {
    throw new Error(`Не удалось загрузить список ваших репозиториев (HTTP ${res.status})`);
  }

  const repos = (await res.json()) as GitHubUserRepoSummary[];
  return repos.filter(
    (r) => !r.private && r.owner.login.toLowerCase() === username.toLowerCase()
  );
}

export function normalizeRepoInput(input: string): string | null {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1];
  if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo)) {
    return null;
  }
  return `${owner}/${repo}`;
}

/**
 * Validates that the repo exists, is public, belongs to `expectedOwner`,
 * and has a latest release with at least one supported binary asset.
 */
export async function inspectOwnRepository(
  rawRepoInput: string,
  expectedOwner: string,
  providerToken?: string | null
): Promise<GitHubReleaseInspection> {
  const normalized = normalizeRepoInput(rawRepoInput);
  if (!normalized) {
    throw new Error('Введите репозиторий в формате owner/repo или ссылку на GitHub.');
  }

  const [inputOwner] = normalized.split('/');
  if (inputOwner.toLowerCase() !== expectedOwner.toLowerCase()) {
    throw new Error(
      `Можно добавлять только собственные репозитории (@${expectedOwner}). Указан владелец @${inputOwner}.`
    );
  }

  const repoRes = await fetch(`https://api.github.com/repos/${normalized}`, {
    headers: buildHeaders(providerToken),
  });

  if (repoRes.status === 404) {
    throw new Error(`Репозиторий ${normalized} не найден или является приватным.`);
  }
  if (!repoRes.ok) {
    throw new Error(`Ошибка проверки репозитория (HTTP ${repoRes.status}).`);
  }

  const repoMeta = (await repoRes.json()) as GitHubUserRepoSummary;
  if (repoMeta.owner.login.toLowerCase() !== expectedOwner.toLowerCase()) {
    throw new Error(`Репозиторий принадлежит @${repoMeta.owner.login}, а не @${expectedOwner}.`);
  }
  if (repoMeta.private) {
    throw new Error(
      'Репозиторий приватный — прямые ссылки на скачивание бинарников без авторизации работать не будут. Сделайте публичный release-репозиторий.'
    );
  }

  const release = await fetchLatestRelease(repoMeta.full_name, providerToken, true);
  const assetCount = Object.values(release.downloads).reduce((sum, list) => sum + list.length, 0);

  if (assetCount === 0) {
    throw new Error(
      `В последнем релизе (${release.version}) не найдено поддерживаемых файлов (.apk, .exe, .msi, .AppImage, .deb, .rpm, .dmg, .pkg).`
    );
  }

  return {
    repoFullName: repoMeta.full_name,
    repoName: repoMeta.name,
    repoDescription: repoMeta.description || '',
    ownerLogin: repoMeta.owner.login,
    ownerAvatarUrl: repoMeta.owner.avatar_url,
    ownerProfileUrl: repoMeta.owner.html_url,
    isPrivate: repoMeta.private,
    release,
    assetCount,
  };
}
