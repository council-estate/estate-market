export type PlatformId = 'android' | 'windows' | 'linux' | 'macos';

export interface PlatformConfig {
  id: PlatformId;
  label: string;
  shortLabel: string;
  extensions: string[];
  primaryExt: string;
}

export interface ReleaseAsset {
  url: string;
  filename: string;
  size: number;
  download_count: number;
  sha256?: string | null;
}

export interface AuthorInfo {
  username: string;
  display_name: string;
  avatar_url: string;
  profile_url: string;
}

export type AppSource = 'official' | 'community' | 'personal';

export type BadgeStyle = 'green' | 'cyan' | 'amber';

export interface DevBadgeInfo {
  badge: string;
  badgeStyle: BadgeStyle;
}

export interface AppEntry {
  id: string;
  name: string;
  tagline: string;
  category?: string;
  version: string;
  published_at: string;
  source: AppSource;
  author_badge?: DevBadgeInfo;
  repo_full_name?: string;
  release_url?: string;
  repo_record_id?: string;
  is_public?: boolean;
  raw_tagline?: string | null;
  author: AuthorInfo;
  notes: string;
  downloads: Record<PlatformId, ReleaseAsset[]>;
  fetch_error?: string;
}

export interface RawCatalogEntry {
  id: string;
  name: string;
  tagline?: string;
  category?: string;
  version: string;
  published_at: string;
  source?: AppSource;
  repo_full_name?: string;
  release_url?: string;
  author: AuthorInfo;
  notes?: string;
  downloads: Partial<Record<PlatformId, ReleaseAsset | ReleaseAsset[] | null>>;
}

export interface TrackedDownload {
  version: string;
  downloadedAt: number;
  platform: PlatformId;
  filename: string;
}

export interface UpdateStatus {
  hasUpdate: boolean;
  installedVersion?: string;
  latestVersion: string;
  downloadedAt?: number;
}

export interface CachedReleasePayload {
  version: string;
  published_at: string;
  release_url: string;
  description?: string | null;
  category?: string | null;
  notes: string;
  downloads: Record<PlatformId, ReleaseAsset[]>;
  fetched_at: string;
}

export interface SupabaseRepoRow {
  id: string;
  user_id: string;
  repo_full_name: string;
  custom_title: string | null;
  tagline: string | null;
  is_public: boolean;
  dev_username: string;
  dev_display_name: string;
  dev_avatar_url: string;
  cached_release?: CachedReleasePayload | null;
  created_at: string;
}

export interface AuthUserProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  profileUrl: string;
  providerToken: string | null;
}

export type ActiveFilter = 'all' | PlatformId | 'updates' | 'personal';

export interface FilterState {
  query: string;
  filter: ActiveFilter;
  dev: string | null;
}
