import './styles.css';

import type { ActiveFilter, AppEntry, AuthUserProfile, PlatformId } from './types';
import { cycleAnsiMode, initAnsiBackground, type AnsiBgMode } from './lib/ansiBg';
import { loadFullCatalog } from './lib/catalog';
import { escapeHtml, stripVersionFromTitle } from './lib/format';
import {
  clearReleaseCache,
  fetchOwnedPublicRepos,
  inspectOwnRepository,
} from './lib/github';
import { detectClientOS, isPlatformId } from './lib/platforms';
import {
  checkIsAllowedDev,
  deleteUserRepo,
  getCurrentUser,
  isSupabaseConfigured,
  onAuthChange,
  saveUserRepo,
  signInWithGitHub,
  signOut,
  updateRepoVisibility,
  updateUserRepoMetadata,
} from './lib/supabase';
import {
  applyCrt,
  applyTheme,
  getCrtEnabled,
  getSavedTheme,
  toggleCrt,
  toggleTheme,
  type ThemeMode,
} from './lib/theme';
import { initTelegramMiniAppIfNeeded, syncTelegramBackButton } from './lib/tma';
import {
  getUpdateStatus,
  loadTrackedDownloads,
  recordDownload,
  type TrackerMap,
} from './lib/tracker';
import {
  createInitialAddRepoState,
  renderAddRepoModal,
  renderEditRepoModal,
  renderSupabaseInfoModal,
  type AddRepoModalState,
  type EditRepoModalState,
} from './ui/addRepoModal';
import { renderAppCard } from './ui/card';
import { renderHeader } from './ui/header';
import { renderNfoDrawer } from './ui/nfoDrawer';
import { paintQrCanvas, renderQrModal, type QrModalData } from './ui/qrModal';

interface AppState {
  apps: AppEntry[];
  warnings: string[];
  isLoading: boolean;
  detectedOS: PlatformId;
  activeFilter: ActiveFilter;
  searchQuery: string;
  activeDev: string | null;
  tracker: TrackerMap;
  user: AuthUserProfile | null;
  supabaseReady: boolean;
  theme: ThemeMode;
  crtEnabled: boolean;
  ansiMode: AnsiBgMode;
  openNfoAppId: string | null;
  qrModal: QrModalData | null;
  addRepoOpen: boolean;
  addRepoState: AddRepoModalState;
  editRepoState: EditRepoModalState | null;
  supabaseInfoOpen: boolean;
  toast: string | null;
}

const initialTheme = getSavedTheme();
const initialCrt = getCrtEnabled();
applyTheme(initialTheme);
applyCrt(initialCrt);
const initialAnsiMode = initAnsiBackground();

const urlParams = new URLSearchParams(window.location.search);
const initialOsParam = urlParams.get('os');
const initialFilter: ActiveFilter = isPlatformId(initialOsParam)
  ? initialOsParam
  : initialOsParam === 'updates'
    ? 'updates'
    : 'all';

const state: AppState = {
  apps: [],
  warnings: [],
  isLoading: true,
  detectedOS: detectClientOS(),
  activeFilter: initialFilter,
  searchQuery: '',
  activeDev: urlParams.get('dev')?.trim() || null,
  tracker: loadTrackedDownloads(),
  user: null,
  supabaseReady: isSupabaseConfigured(),
  theme: initialTheme,
  crtEnabled: initialCrt,
  ansiMode: initialAnsiMode,
  openNfoAppId: urlParams.get('app')?.trim() || null,
  qrModal: null,
  addRepoOpen: false,
  addRepoState: createInitialAddRepoState(),
  editRepoState: null,
  supabaseInfoOpen: false,
  toast: null,
};

let toastTimer: number | null = null;

function showToast(message: string): void {
  state.toast = message;
  renderToastOnly();
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    state.toast = null;
    renderToastOnly();
  }, 2800);
}

function renderToastOnly(): void {
  const existing = document.getElementById('bbs-toast');
  if (!state.toast) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.textContent = state.toast;
    return;
  }
  const el = document.createElement('div');
  el.id = 'bbs-toast';
  el.className =
    'fixed bottom-4 right-4 z-[70] px-3.5 py-2 bg-[var(--surface)] border border-[var(--accent)] font-mono-bbs text-xs text-[var(--accent)] shadow-lg';
  el.textContent = state.toast;
  document.body.appendChild(el);
}

function syncUrlParams(): void {
  const params = new URLSearchParams();
  if (state.openNfoAppId) params.set('app', state.openNfoAppId);
  if (state.activeDev) params.set('dev', state.activeDev);
  if (isPlatformId(state.activeFilter) || state.activeFilter === 'updates') {
    params.set('os', state.activeFilter);
  }
  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}

function getFilteredApps(): AppEntry[] {
  const q = state.searchQuery.trim().toLowerCase();
  const devFilter = state.activeDev?.toLowerCase() || null;

  return state.apps.filter((app) => {
    if (devFilter && app.author.username.toLowerCase() !== devFilter) {
      return false;
    }

    if (state.activeFilter === 'updates') {
      const status = getUpdateStatus(app.id, app.version, state.tracker);
      if (!status.hasUpdate) return false;
    } else if (state.activeFilter === 'personal') {
      if (app.source !== 'personal') return false;
    } else if (isPlatformId(state.activeFilter)) {
      if (app.downloads[state.activeFilter].length === 0) return false;
    }

    if (q) {
      const hay = [
        app.name,
        app.tagline,
        app.category || '',
        app.author.username,
        app.author.display_name,
        app.repo_full_name || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

function countUpdatableApps(): number {
  return state.apps.filter((app) => getUpdateStatus(app.id, app.version, state.tracker).hasUpdate)
    .length;
}

function countPersonalApps(): number {
  return state.apps.filter((app) => app.source === 'personal').length;
}

function hasAnyOverlayOpen(): boolean {
  return Boolean(
    state.qrModal ||
      state.addRepoOpen ||
      state.editRepoState ||
      state.supabaseInfoOpen ||
      state.openNfoAppId
  );
}

function closeTopOverlay(): void {
  if (state.qrModal) {
    state.qrModal = null;
  } else if (state.editRepoState) {
    state.editRepoState = null;
  } else if (state.addRepoOpen) {
    state.addRepoOpen = false;
  } else if (state.supabaseInfoOpen) {
    state.supabaseInfoOpen = false;
  } else if (state.openNfoAppId) {
    state.openNfoAppId = null;
    syncUrlParams();
  }
  render();
}

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;

  // Preserve search focus & cursor position across re-renders
  const activeEl = document.activeElement as HTMLInputElement | null;
  const searchFocused = activeEl?.id === 'search-input';
  const selStart = searchFocused ? activeEl.selectionStart : null;
  const selEnd = searchFocused ? activeEl.selectionEnd : null;

  const filtered = getFilteredApps();
  const updatableCount = countUpdatableApps();
  const personalCount = countPersonalApps();

  const headerHtml = renderHeader({
    detectedOS: state.detectedOS,
    activeFilter: state.activeFilter,
    searchQuery: state.searchQuery,
    activeDev: state.activeDev,
    totalApps: state.apps.length,
    visibleApps: filtered.length,
    updatableCount,
    personalCount,
    user: state.user,
    supabaseReady: state.supabaseReady,
    theme: state.theme,
    crtEnabled: state.crtEnabled,
    ansiMode: state.ansiMode,
    isLoading: state.isLoading,
  });

  const warningsHtml =
    state.warnings.length > 0
      ? `
        <div class="mb-4 p-3 bg-[var(--amber-dim)] border border-[var(--amber)] font-mono-bbs text-xs text-[var(--amber)]">
          ${state.warnings.map((w) => `<div>! ${escapeHtml(w)}</div>`).join('')}
        </div>
      `
      : '';

  let mainContentHtml = '';
  if (state.isLoading && state.apps.length === 0) {
    mainContentHtml = `
      <div class="bbs-panel p-8 text-center font-mono-bbs text-sm text-[var(--text-muted)]">
        <span>ПОДКЛЮЧЕНИЕ К ФАЙЛОВОМУ АРХИВУ</span><span class="bbs-cursor ml-1"></span>
      </div>
    `;
  } else if (filtered.length === 0) {
    const emptyMsg =
      state.activeFilter === 'updates'
        ? 'Все отслеживаемые приложения актуальны. Скачайте сборку из каталога, чтобы начать отслеживать её обновления.'
        : 'По текущему фильтру релизы не найдены.';
    mainContentHtml = `
      <div class="bbs-panel p-8 text-center space-y-3">
        <div class="font-mono-bbs text-sm text-[var(--accent)]">[ 0 ЗАПИСЕЙ ]</div>
        <p class="text-sm text-[var(--text-muted)] max-w-md mx-auto">${escapeHtml(emptyMsg)}</p>
        ${
          state.activeFilter !== 'all' || state.searchQuery || state.activeDev
            ? `<button type="button" id="btn-empty-reset" class="bbs-btn-secondary px-3 py-1.5 text-xs cursor-pointer">Сбросить фильтры</button>`
            : ''
        }
      </div>
    `;
  } else {
    mainContentHtml = `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        ${filtered
          .map((app, index) =>
            renderAppCard({
              app,
              detectedOS: state.detectedOS,
              updateStatus: getUpdateStatus(app.id, app.version, state.tracker),
              index,
            })
          )
          .join('')}
      </div>
    `;
  }

  const openNfoApp = state.openNfoAppId
    ? state.apps.find((a) => a.id === state.openNfoAppId) || null
    : null;

  const overlayHtml = [
    openNfoApp
      ? renderNfoDrawer({
          app: openNfoApp,
          detectedOS: state.detectedOS,
          updateStatus: getUpdateStatus(openNfoApp.id, openNfoApp.version, state.tracker),
          user: state.user,
        })
      : '',
    state.qrModal ? renderQrModal(state.qrModal) : '',
    state.addRepoOpen && state.user ? renderAddRepoModal(state.user, state.addRepoState) : '',
    state.editRepoState ? renderEditRepoModal(state.editRepoState) : '',
    state.supabaseInfoOpen ? renderSupabaseInfoModal() : '',
  ].join('');

  root.innerHTML = `
    <div class="min-h-screen flex flex-col">
      ${headerHtml}

      <main class="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        ${warningsHtml}

        <!-- Compact BBS Section Strip -->
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2 font-mono-bbs text-[11px] text-[var(--text-muted)]">
          <div>
            <span>DIR: </span>
            <span class="text-[var(--text)]">/RELEASES/${
              state.activeFilter === 'all' ? 'ALL' : state.activeFilter.toUpperCase()
            }</span>
            ${state.activeDev ? `<span class="text-[var(--accent)]">/@${escapeHtml(state.activeDev)}</span>` : ''}
          </div>
          <div>
            ПОКАЗАНО: <strong class="text-[var(--text)]">${filtered.length}</strong> · НАЖМИТЕ <span class="text-[var(--accent)]">.NFO</span> ДЛЯ ХЭШЕЙ И CHANGELOG
          </div>
        </div>

        ${mainContentHtml}
      </main>

      <footer class="border-t border-[var(--border)] bbs-chrome mt-8">
        <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2 font-mono-bbs text-[11px] text-[var(--text-muted)]">
          <span>ESTATE.MARKET BBS // ПРЯМАЯ РАЗДАЧА С GITHUB RELEASES // FUCK U WE'RE IN AN ESTATE</span>
          <span>PWA + OFFLINE CACHE · NO TRACKERS · ZERO SERVER</span>
        </div>
      </footer>
    </div>

    ${overlayHtml}
  `;

  if (searchFocused) {
    const nextInput = document.getElementById('search-input') as HTMLInputElement | null;
    if (nextInput) {
      nextInput.focus();
      if (selStart !== null && selEnd !== null) {
        nextInput.setSelectionRange(selStart, selEnd);
      }
    }
  }

  if (state.qrModal) {
    void paintQrCanvas(state.qrModal.url);
  }

  syncTelegramBackButton(hasAnyOverlayOpen(), closeTopOverlay);
  bindEvents();
  renderToastOnly();
}

async function refreshCatalog(forceRefresh = false): Promise<void> {
  state.isLoading = true;
  if (forceRefresh) {
    clearReleaseCache();
  }
  render();

  try {
    const res = await loadFullCatalog(state.user, forceRefresh);
    state.apps = res.apps;
    state.warnings = res.warnings;
  } catch (err) {
    state.warnings = [err instanceof Error ? err.message : 'Ошибка загрузки каталога'];
  } finally {
    state.isLoading = false;
    render();
  }
}

async function openAddRepoModal(): Promise<void> {
  if (!state.user) return;
  state.addRepoOpen = true;
  state.addRepoState = createInitialAddRepoState();
  state.addRepoState.loadingOwnedRepos = true;
  render();

  try {
    const repos = await fetchOwnedPublicRepos(state.user.username, state.user.providerToken);
    state.addRepoState.ownedRepos = repos;
  } catch (err) {
    state.addRepoState.error =
      err instanceof Error ? err.message : 'Не удалось загрузить список ваших репозиториев.';
  } finally {
    state.addRepoState.loadingOwnedRepos = false;
    if (state.addRepoOpen) render();
  }
}

async function runRepoInspection(repoText: string): Promise<void> {
  if (!state.user) return;
  state.addRepoState.repoInput = repoText;
  state.addRepoState.inspecting = true;
  state.addRepoState.error = null;
  state.addRepoState.inspection = null;
  render();

  try {
    const inspection = await inspectOwnRepository(
      repoText,
      state.user.username,
      state.user.providerToken
    );
    state.addRepoState.inspection = inspection;
    state.addRepoState.repoInput = inspection.repoFullName;
    if (!state.addRepoState.customTitle) {
      state.addRepoState.customTitle = stripVersionFromTitle(
        inspection.repoName,
        inspection.repoName
      );
    }
    if (!state.addRepoState.tagline && inspection.repoDescription) {
      state.addRepoState.tagline = inspection.repoDescription;
    }
  } catch (err) {
    state.addRepoState.error = err instanceof Error ? err.message : 'Ошибка проверки репозитория';
  } finally {
    state.addRepoState.inspecting = false;
    if (state.addRepoOpen) render();
  }
}

async function handleSaveRepo(e: Event): Promise<void> {
  e.preventDefault();
  if (!state.user || !state.addRepoState.inspection) return;

  const ins = state.addRepoState.inspection;
  state.addRepoState.saving = true;
  state.addRepoState.error = null;
  render();

  try {
    await saveUserRepo({
      userId: state.user.id,
      repoFullName: ins.repoFullName,
      customTitle: state.addRepoState.customTitle.trim() || ins.repoName,
      tagline: state.addRepoState.tagline.trim() || ins.repoDescription || null,
      isPublic: state.addRepoState.isPublic,
      devUsername: ins.ownerLogin,
      devDisplayName: state.user.displayName || ins.ownerLogin,
      devAvatarUrl: ins.ownerAvatarUrl,
      cachedRelease: ins.release,
    });
    state.addRepoOpen = false;
    showToast(`Добавлено: ${ins.repoFullName}`);
    await refreshCatalog(false);
  } catch (err) {
    state.addRepoState.error = err instanceof Error ? err.message : 'Ошибка сохранения в Supabase';
    state.addRepoState.saving = false;
    render();
  }
}

async function copyToClipboard(text: string, feedback = 'Скопировано в буфер'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(feedback);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(feedback);
  }
}

async function shareApp(app: AppEntry): Promise<void> {
  const url = `${window.location.origin}${window.location.pathname}?app=${encodeURIComponent(app.id)}`;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${app.name} ${app.version} — Estate Market`,
        text: app.tagline || `Скачать ${app.name} (${app.version})`,
        url,
      });
      return;
    } catch {
      // user cancelled or share unavailable -> fallback to clipboard
    }
  }
  await copyToClipboard(url, 'Ссылка на релиз скопирована');
}

function bindEvents(): void {
  // Search input
  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  searchInput?.addEventListener('input', (e) => {
    state.searchQuery = (e.target as HTMLInputElement).value;
    render();
  });

  // Reset home / clear filters
  document.getElementById('btn-reset-home')?.addEventListener('click', () => {
    state.activeFilter = 'all';
    state.searchQuery = '';
    state.activeDev = null;
    syncUrlParams();
    render();
  });

  document.getElementById('btn-empty-reset')?.addEventListener('click', () => {
    state.activeFilter = 'all';
    state.searchQuery = '';
    state.activeDev = null;
    syncUrlParams();
    render();
  });

  document.getElementById('btn-clear-dev')?.addEventListener('click', () => {
    state.activeDev = null;
    syncUrlParams();
    render();
  });

  // Top bar utilities
  document.getElementById('btn-refresh')?.addEventListener('click', () => {
    showToast('Обновление каталога...');
    void refreshCatalog(true);
  });

  document.getElementById('btn-toggle-theme')?.addEventListener('click', () => {
    state.theme = toggleTheme();
    render();
  });

  document.getElementById('btn-toggle-crt')?.addEventListener('click', () => {
    state.crtEnabled = toggleCrt();
    render();
  });

  document.getElementById('btn-toggle-ansi')?.addEventListener('click', () => {
    state.ansiMode = cycleAnsiMode();
    render();
  });

  // Auth buttons
  document.getElementById('btn-login')?.addEventListener('click', async () => {
    try {
      await signInWithGitHub();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка входа через GitHub');
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await signOut();
    state.user = null;
    if (state.activeFilter === 'personal') state.activeFilter = 'all';
    showToast('Вы вышли из аккаунта');
    await refreshCatalog(false);
  });

  document.getElementById('btn-add-repo')?.addEventListener('click', () => {
    void openAddRepoModal();
  });

  document.getElementById('btn-supabase-info')?.addEventListener('click', () => {
    state.supabaseInfoOpen = true;
    render();
  });

  // OS / Category Filter chips
  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.filter as ActiveFilter | undefined;
      if (!val) return;
      state.activeFilter = val;
      syncUrlParams();
      render();
    });
  });

  // Developer filter buttons
  document.querySelectorAll<HTMLElement>('[data-filter-dev]').forEach((el) => {
    el.addEventListener('click', () => {
      const dev = el.dataset.filterDev;
      if (!dev) return;
      state.activeDev = dev;
      syncUrlParams();
      render();
    });
  });

  document.querySelectorAll<HTMLElement>('[data-filter-dev-from-drawer]').forEach((el) => {
    el.addEventListener('click', () => {
      const dev = el.dataset.filterDevFromDrawer;
      if (!dev) return;
      state.activeDev = dev;
      state.openNfoAppId = null;
      syncUrlParams();
      render();
    });
  });

  // Download tracking links
  document.querySelectorAll<HTMLAnchorElement>('[data-download-app]').forEach((link) => {
    link.addEventListener('click', () => {
      const appId = link.dataset.downloadApp;
      const version = link.dataset.downloadVersion;
      const platform = link.dataset.downloadPlatform;
      const filename = link.dataset.downloadFilename || 'binary';
      if (appId && version && isPlatformId(platform)) {
        state.tracker = recordDownload(appId, version, platform, filename);
        showToast(`Отмечено скачивание ${version}`);
        window.setTimeout(() => render(), 200);
      }
    });
  });

  // Open NFO Drawer
  document.querySelectorAll<HTMLElement>('[data-open-nfo]').forEach((el) => {
    el.addEventListener('click', () => {
      const appId = el.dataset.openNfo;
      if (!appId) return;
      state.openNfoAppId = appId;
      syncUrlParams();
      render();
    });
  });

  // Open QR Modal from card (uses first Android APK)
  document.querySelectorAll<HTMLElement>('[data-open-qr]').forEach((el) => {
    el.addEventListener('click', () => {
      const appId = el.dataset.openQr;
      const app = state.apps.find((a) => a.id === appId);
      const apk = app?.downloads.android[0];
      if (!app || !apk) return;
      state.qrModal = {
        appId: app.id,
        appName: app.name,
        version: app.version,
        filename: apk.filename,
        url: apk.url,
        size: apk.size,
      };
      render();
    });
  });

  // Open QR Modal from specific asset inside NFO drawer
  document.querySelectorAll<HTMLElement>('[data-open-qr-asset]').forEach((el) => {
    el.addEventListener('click', () => {
      const appId = el.dataset.openQrAsset;
      const app = state.apps.find((a) => a.id === appId);
      const url = el.dataset.qrUrl;
      const filename = el.dataset.qrFilename;
      const size = Number(el.dataset.qrSize || '0');
      if (!app || !url || !filename) return;
      state.qrModal = {
        appId: app.id,
        appName: app.name,
        version: app.version,
        filename,
        url,
        size,
      };
      render();
    });
  });

  // Copy buttons (SHA-256, QR URL)
  document.querySelectorAll<HTMLElement>('[data-copy-text]').forEach((el) => {
    el.addEventListener('click', () => {
      const text = el.dataset.copyText;
      if (!text) return;
      void copyToClipboard(text, 'Скопировано в буфер обмена');
    });
  });

  // Share button in NFO drawer
  document.querySelectorAll<HTMLElement>('[data-share-app]').forEach((el) => {
    el.addEventListener('click', () => {
      const app = state.apps.find((a) => a.id === el.dataset.shareApp);
      if (app) void shareApp(app);
    });
  });

  // Owner record actions in NFO drawer
  document.querySelectorAll<HTMLElement>('[data-edit-repo]').forEach((el) => {
    el.addEventListener('click', () => {
      const repoId = el.dataset.editRepo;
      const app = state.apps.find((a) => a.repo_record_id === repoId);
      if (!app || !app.repo_record_id) return;
      state.editRepoState = {
        repoId: app.repo_record_id,
        repoFullName: app.repo_full_name || app.name,
        customTitle: app.name,
        tagline:
          app.raw_tagline !== undefined && app.raw_tagline !== null
            ? app.raw_tagline
            : app.category && app.category !== 'Сообщество' && app.category !== 'Личная полка'
              ? `[${app.category}] ${app.tagline}`.trim()
              : app.tagline,
        isPublic: app.is_public !== false,
        saving: false,
        error: null,
      };
      render();
    });
  });

  document.querySelectorAll<HTMLElement>('[data-toggle-repo-visibility]').forEach((el) => {
    el.addEventListener('click', async () => {
      const repoId = el.dataset.toggleRepoVisibility;
      const nextPublic = el.dataset.nextPublic === 'true';
      if (!repoId) return;
      try {
        await updateRepoVisibility(repoId, nextPublic);
        showToast(nextPublic ? 'Репозиторий опубликован для всех' : 'Перенесено в личную полку');
        await refreshCatalog(false);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка обновления видимости');
      }
    });
  });

  document.querySelectorAll<HTMLElement>('[data-delete-repo]').forEach((el) => {
    el.addEventListener('click', async () => {
      const repoId = el.dataset.deleteRepo;
      if (!repoId) return;
      if (!window.confirm('Удалить этот репозиторий из каталога Estate Market?')) return;
      try {
        await deleteUserRepo(repoId);
        state.openNfoAppId = null;
        syncUrlParams();
        showToast('Репозиторий удалён из каталога');
        await refreshCatalog(false);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка удаления');
      }
    });
  });

  // Close overlays
  document.getElementById('btn-close-nfo')?.addEventListener('click', closeTopOverlay);
  document.getElementById('nfo-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTopOverlay();
  });

  document.getElementById('btn-close-qr')?.addEventListener('click', closeTopOverlay);
  document.getElementById('qr-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTopOverlay();
  });

  document.getElementById('btn-close-sb-info')?.addEventListener('click', closeTopOverlay);
  document.getElementById('btn-ok-sb-info')?.addEventListener('click', closeTopOverlay);
  document.getElementById('supabase-info-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTopOverlay();
  });

  // Add Repo Modal bindings
  document.getElementById('btn-close-add-repo')?.addEventListener('click', closeTopOverlay);
  document.getElementById('btn-cancel-add-repo')?.addEventListener('click', closeTopOverlay);
  document.getElementById('add-repo-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTopOverlay();
  });

  const selectOwned = document.getElementById('select-owned-repo') as HTMLSelectElement | null;
  selectOwned?.addEventListener('change', () => {
    if (selectOwned.value) {
      void runRepoInspection(selectOwned.value);
    }
  });

  const inputRepo = document.getElementById('input-repo-name') as HTMLInputElement | null;
  inputRepo?.addEventListener('input', () => {
    state.addRepoState.repoInput = inputRepo.value;
  });

  document.getElementById('btn-inspect-repo')?.addEventListener('click', () => {
    void runRepoInspection(state.addRepoState.repoInput);
  });

  const inputTitle = document.getElementById('input-custom-title') as HTMLInputElement | null;
  inputTitle?.addEventListener('input', () => {
    state.addRepoState.customTitle = inputTitle.value;
  });

  const inputTagline = document.getElementById('input-tagline') as HTMLInputElement | null;
  inputTagline?.addEventListener('input', () => {
    state.addRepoState.tagline = inputTagline.value;
  });

  document.querySelectorAll<HTMLInputElement>('input[name="repo-visibility"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      state.addRepoState.isPublic = radio.value === 'public';
      render();
    });
  });

  document.getElementById('add-repo-form')?.addEventListener('submit', (e) => {
    void handleSaveRepo(e);
  });

  // Edit Repo Modal bindings
  document.getElementById('btn-close-edit-repo')?.addEventListener('click', closeTopOverlay);
  document.getElementById('btn-cancel-edit-repo')?.addEventListener('click', closeTopOverlay);
  document.getElementById('edit-repo-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTopOverlay();
  });

  const editTitle = document.getElementById('edit-custom-title') as HTMLInputElement | null;
  editTitle?.addEventListener('input', () => {
    if (state.editRepoState) state.editRepoState.customTitle = editTitle.value;
  });

  const editTagline = document.getElementById('edit-tagline') as HTMLTextAreaElement | null;
  editTagline?.addEventListener('input', () => {
    if (state.editRepoState) state.editRepoState.tagline = editTagline.value;
  });

  document
    .querySelectorAll<HTMLInputElement>('input[name="edit-repo-visibility"]')
    .forEach((radio) => {
      radio.addEventListener('change', () => {
        if (state.editRepoState) {
          state.editRepoState.isPublic = radio.value === 'public';
          render();
        }
      });
    });

  document.getElementById('edit-repo-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.editRepoState) return;
    const target = state.editRepoState;
    target.saving = true;
    target.error = null;
    render();
    try {
      await updateUserRepoMetadata(target.repoId, {
        customTitle: target.customTitle.trim() || null,
        tagline: target.tagline.trim() || null,
        isPublic: target.isPublic,
      });
      state.editRepoState = null;
      showToast('Запись обновлена');
      await refreshCatalog(false);
    } catch (err) {
      if (state.editRepoState) {
        state.editRepoState.error =
          err instanceof Error ? err.message : 'Ошибка сохранения изменений';
        state.editRepoState.saving = false;
      }
      render();
    }
  });
}

// Global keyboard shortcuts (Escape to close overlays, "/" to focus search)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && hasAnyOverlayOpen()) {
    e.preventDefault();
    closeTopOverlay();
    return;
  }
  if (
    e.key === '/' &&
    !hasAnyOverlayOpen() &&
    document.activeElement?.tagName !== 'INPUT' &&
    document.activeElement?.tagName !== 'TEXTAREA'
  ) {
    e.preventDefault();
    const input = document.getElementById('search-input') as HTMLInputElement | null;
    input?.focus();
  }
});

// Register PWA Service Worker
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // ignore SW registration failure in restricted contexts
    });
  });
}

function consumeOAuthErrorFromUrl(): string | null {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const queryParams = new URLSearchParams(window.location.search);
  const desc =
    hashParams.get('error_description') ||
    queryParams.get('error_description') ||
    hashParams.get('error') ||
    queryParams.get('error');
  if (!desc) return null;

  queryParams.delete('error');
  queryParams.delete('error_code');
  queryParams.delete('error_description');
  const qs = queryParams.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  return desc.replace(/\+/g, ' ');
}

async function enforceWhitelistSession(user: AuthUserProfile | null): Promise<AuthUserProfile | null> {
  if (!user) return null;
  const allowed = await checkIsAllowedDev();
  if (!allowed) {
    await signOut();
    showToast(`Доступ закрыт: @${user.username} не в белом списке`);
    return null;
  }
  return user;
}

async function bootstrap(): Promise<void> {
  render();
  void initTelegramMiniAppIfNeeded();

  const oauthErr = consumeOAuthErrorFromUrl();
  if (oauthErr) {
    showToast(oauthErr);
  }

  if (state.supabaseReady) {
    state.user = await enforceWhitelistSession(await getCurrentUser());
    onAuthChange((nextUser) => {
      void (async () => {
        const verified = await enforceWhitelistSession(nextUser);
        const prevId = state.user?.id || null;
        const nextId = verified?.id || null;
        state.user = verified;
        if (prevId !== nextId) {
          await refreshCatalog(false);
        } else {
          render();
        }
      })();
    });
  }

  await refreshCatalog(false);
}

void bootstrap();
