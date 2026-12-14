import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AuthUserProfile,
  BadgeStyle,
  CachedReleasePayload,
  DevBadgeInfo,
  SupabaseRepoRow,
} from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

let client: SupabaseClient | null = null;

if (supabaseUrl && supabaseAnonKey) {
  client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export function isSupabaseConfigured(): boolean {
  return client !== null;
}

export function extractUserProfile(session: Session | null): AuthUserProfile | null {
  if (!session?.user) return null;
  const meta = session.user.user_metadata || {};
  const username: string =
    meta.user_name ||
    meta.preferred_username ||
    meta.login ||
    session.user.email?.split('@')[0] ||
    'developer';
  const displayName: string = meta.full_name || meta.name || username;
  const avatarUrl: string =
    meta.avatar_url || `https://github.com/${encodeURIComponent(username)}.png`;

  return {
    id: session.user.id,
    username,
    displayName,
    avatarUrl,
    profileUrl: `https://github.com/${encodeURIComponent(username)}`,
    providerToken: session.provider_token || null,
  };
}

export async function getCurrentUser(): Promise<AuthUserProfile | null> {
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) return null;
  return extractUserProfile(data.session);
}

export function onAuthChange(callback: (user: AuthUserProfile | null) => void): () => void {
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(extractUserProfile(session));
  });
  return () => data.subscription.unsubscribe();
}

export async function signInWithGitHub(): Promise<void> {
  if (!client) {
    throw new Error('Supabase не настроен. Укажите VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.');
  }
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'github',
    options: {
      scopes: 'read:user',
      redirectTo,
    },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!client) return;
  await client.auth.signOut();
}

export async function checkIsAllowedDev(): Promise<boolean> {
  if (!client) return false;
  const { data, error } = await client.rpc('is_allowed_dev');
  if (error) {
    console.warn('[Estate Market] Ошибка проверки белого списка:', error.message);
    return true; // fail open only if RPC wasn't migrated yet; RLS still enforces DB writes
  }
  return Boolean(data);
}

export async function fetchDevBadges(): Promise<Record<string, DevBadgeInfo>> {
  if (!client) return {};
  const { data, error } = await client.rpc('get_dev_badges');
  if (error || !Array.isArray(data)) {
    return {};
  }
  const map: Record<string, DevBadgeInfo> = {};
  for (const row of data as Array<{
    github_username?: string;
    badge?: string;
    badge_style?: string;
  }>) {
    const key = (row.github_username || '').trim().toLowerCase();
    const label = (row.badge || '').trim();
    if (!key || !label) continue;
    const style: BadgeStyle =
      row.badge_style === 'green' || row.badge_style === 'amber' ? row.badge_style : 'cyan';
    map[key] = { badge: label, badgeStyle: style };
  }
  return map;
}

export async function fetchSupabaseRepos(): Promise<SupabaseRepoRow[]> {
  if (!client) return [];
  const { data, error } = await client
    .from('repos')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('[Estate Market] Не удалось загрузить репозитории из Supabase:', error.message);
    return [];
  }
  return (data || []) as SupabaseRepoRow[];
}

export interface UpsertRepoPayload {
  userId: string;
  repoFullName: string;
  customTitle: string | null;
  tagline: string | null;
  isPublic: boolean;
  devUsername: string;
  devDisplayName: string;
  devAvatarUrl: string;
  cachedRelease: CachedReleasePayload;
}

export async function saveUserRepo(payload: UpsertRepoPayload): Promise<SupabaseRepoRow> {
  if (!client) {
    throw new Error('Supabase не подключён.');
  }

  const row = {
    user_id: payload.userId,
    repo_full_name: payload.repoFullName,
    custom_title: payload.customTitle || null,
    tagline: payload.tagline || null,
    is_public: payload.isPublic,
    dev_username: payload.devUsername,
    dev_display_name: payload.devDisplayName,
    dev_avatar_url: payload.devAvatarUrl,
    cached_release: payload.cachedRelease,
  };

  const { data, error } = await client
    .from('repos')
    .upsert(row, { onConflict: 'user_id,repo_full_name' })
    .select()
    .single();

  if (error) {
    if (error.message.toLowerCase().includes('row-level security')) {
      throw new Error(
        'Ваш GitHub-аккаунт не добавлен в белый список участников архива (allowed_devs).'
      );
    }
    throw new Error(error.message);
  }
  return data as SupabaseRepoRow;
}

export async function updateRepoVisibility(repoId: string, isPublic: boolean): Promise<void> {
  if (!client) throw new Error('Supabase не подключён.');
  const { error } = await client
    .from('repos')
    .update({ is_public: isPublic })
    .eq('id', repoId);
  if (error) throw new Error(error.message);
}

export interface UpdateRepoMetaPayload {
  customTitle: string | null;
  tagline: string | null;
  isPublic: boolean;
}

export async function updateUserRepoMetadata(
  repoId: string,
  payload: UpdateRepoMetaPayload
): Promise<void> {
  if (!client) throw new Error('Supabase не подключён.');
  const { error } = await client
    .from('repos')
    .update({
      custom_title: payload.customTitle || null,
      tagline: payload.tagline || null,
      is_public: payload.isPublic,
    })
    .eq('id', repoId);
  if (error) {
    if (error.message.toLowerCase().includes('row-level security')) {
      throw new Error('Нет прав на редактирование этой записи.');
    }
    throw new Error(error.message);
  }
}

export async function updateRepoCachedRelease(
  repoId: string,
  cachedRelease: CachedReleasePayload
): Promise<void> {
  if (!client) return;
  await client
    .from('repos')
    .update({ cached_release: cachedRelease })
    .eq('id', repoId);
}

export async function deleteUserRepo(repoId: string): Promise<void> {
  if (!client) throw new Error('Supabase не подключён.');
  const { error } = await client.from('repos').delete().eq('id', repoId);
  if (error) throw new Error(error.message);
}
