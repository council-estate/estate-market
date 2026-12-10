import type { ActiveFilter, AuthUserProfile, PlatformId } from '../types';
import { getAnsiModeLabel, type AnsiBgMode } from '../lib/ansiBg';
import { escapeHtml } from '../lib/format';
import { PLATFORM_MAP, PLATFORMS } from '../lib/platforms';
import type { ThemeMode } from '../lib/theme';

export interface HeaderRenderProps {
  detectedOS: PlatformId;
  activeFilter: ActiveFilter;
  searchQuery: string;
  activeDev: string | null;
  totalApps: number;
  visibleApps: number;
  updatableCount: number;
  personalCount: number;
  user: AuthUserProfile | null;
  supabaseReady: boolean;
  theme: ThemeMode;
  crtEnabled: boolean;
  ansiMode: AnsiBgMode;
  isLoading: boolean;
}

export function renderHeader(props: HeaderRenderProps): string {
  const {
    detectedOS,
    activeFilter,
    searchQuery,
    activeDev,
    totalApps,
    visibleApps,
    updatableCount,
    personalCount,
    user,
    supabaseReady,
    theme,
    crtEnabled,
    ansiMode,
    isLoading,
  } = props;

  const detectedLabel = PLATFORM_MAP[detectedOS].shortLabel;

  const osChips = PLATFORMS.map((p) => {
    const isDetected = p.id === detectedOS;
    const isActive = activeFilter === p.id;
    return `
      <button
        type="button"
        class="bbs-chip px-2.5 py-1.5 inline-flex items-center gap-1.5 cursor-pointer"
        data-filter="${p.id}"
        data-active="${isActive}"
        title="${isDetected ? `Обнаружена ваша ОС (${p.label})` : `Фильтр: ${p.label}`}"
      >
        ${isDetected ? '<span class="inline-block w-1.5 h-1.5 bg-[var(--accent)]" aria-hidden="true"></span>' : ''}
        <span>${p.label}</span>
        ${isDetected ? '<span class="text-[10px] opacity-75 hidden sm:inline">[ОС]</span>' : ''}
      </button>
    `;
  }).join('');

  const authBlock = user
    ? `
      <div class="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          id="btn-add-repo"
          class="bbs-btn-primary px-3 py-1.5 text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-1.5"
        >
          <span>+</span>
          <span>Добавить репо</span>
        </button>
        <div class="bbs-panel px-2.5 py-1 flex items-center gap-2">
          <img
            src="${escapeHtml(user.avatarUrl)}"
            alt="${escapeHtml(user.username)}"
            class="w-5 h-5 object-cover border border-[var(--border-strong)]"
            loading="lazy"
          />
          <button
            type="button"
            class="font-mono-bbs text-xs text-[var(--text-strong)] hover:text-[var(--accent)] cursor-pointer"
            data-filter-dev="${escapeHtml(user.username)}"
            title="Показать мои приложения"
          >@${escapeHtml(user.username)}</button>
          <button
            type="button"
            id="btn-logout"
            class="font-mono-bbs text-[11px] text-[var(--text-muted)] hover:text-[var(--danger)] ml-1 cursor-pointer"
            title="Выйти из GitHub"
          >[выход]</button>
        </div>
      </div>
    `
    : supabaseReady
      ? `
        <button
          type="button"
          id="btn-login"
          class="bbs-btn-secondary px-3 py-1.5 text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-2"
        >
          <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/>
          </svg>
          <span>Войти через GitHub</span>
        </button>
      `
      : `
        <button
          type="button"
          id="btn-supabase-info"
          class="bbs-btn-secondary px-2.5 py-1.5 text-xs cursor-pointer text-[var(--text-muted)]"
          title="Режим без Supabase: используется catalog.json"
        >[АВТОНОМНЫЙ РЕЖИМ]</button>
      `;

  return `
    <header class="border-b border-[var(--border)] bbs-chrome sticky top-0 z-30">
      <!-- Top BBS Node Status Bar -->
      <div class="border-b border-[var(--border)] bg-[var(--bg)]">
        <div class="max-w-6xl mx-auto px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono-bbs text-[11px] text-[var(--text-muted)]">
          <div class="flex items-center gap-3 flex-wrap">
            <span class="inline-flex items-center gap-1.5 text-[var(--accent)]">
              <span class="inline-block w-2 h-2 bg-[var(--accent)]"></span>
              <span>NODE 01 // ОНЛАЙН</span>
            </span>
            <span class="hidden sm:inline text-[var(--border-strong)]">│</span>
            <span>ОС: <strong class="text-[var(--text)]">${detectedLabel}</strong></span>
            <span class="hidden sm:inline text-[var(--border-strong)]">│</span>
            <span>АРХИВ: <strong class="text-[var(--text)]">${visibleApps}/${totalApps}</strong></span>
            ${
              isLoading
                ? '<span class="text-[var(--amber)]">[СИНХРОНИЗАЦИЯ...]</span>'
                : '<span class="hidden md:inline">КАНАЛ: GITHUB RELEASES CDN</span>'
            }
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              id="btn-refresh"
              class="hover:text-[var(--accent)] cursor-pointer transition-colors"
              title="Обновить список релизов"
            >[ОБНОВИТЬ]</button>
            <button
              type="button"
              id="btn-toggle-ansi"
              class="hover:text-[var(--accent)] cursor-pointer transition-colors"
              title="Переключить анимированный ANSI-фон (Волна / 3D / Выкл)"
            >[ANSI:${getAnsiModeLabel(ansiMode)}]</button>
            <button
              type="button"
              id="btn-toggle-crt"
              class="hover:text-[var(--accent)] cursor-pointer transition-colors ${theme === 'light' ? 'hidden' : ''}"
              title="Переключить эффект ЭЛТ-строк"
            >[CRT:${crtEnabled ? 'ВКЛ' : 'ВЫКЛ'}]</button>
            <button
              type="button"
              id="btn-toggle-theme"
              class="hover:text-[var(--accent)] cursor-pointer transition-colors"
              title="Переключить тему оформления"
            >[ТЕМА:${theme === 'dark' ? 'ЭЛТ' : 'ЛИСТИНГ'}]</button>
          </div>
        </div>
      </div>

      <!-- Main Header Bar -->
      <div class="max-w-6xl mx-auto px-4 py-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <!-- Brand / BBS ANSI Title -->
          <button
            type="button"
            id="btn-reset-home"
            class="text-left group cursor-pointer flex items-center gap-3"
            title="Сбросить фильтры"
          >
            <div class="w-10 h-10 border border-[var(--accent)] bg-[var(--bg)] flex items-center justify-center font-mono-bbs font-bold text-sm text-[var(--accent)] bbs-glow shrink-0">
              EM
            </div>
            <div>
              <div class="font-mono-bbs text-base sm:text-lg font-bold tracking-wider text-[var(--text-strong)] group-hover:text-[var(--accent)] transition-colors bbs-glow flex items-center gap-1.5">
                <span>ESTATE.MARKET</span>
                <span class="text-xs font-normal text-[var(--text-muted)] hidden sm:inline">// FILEBASE</span>
              </div>
              <div class="font-mono-bbs text-[11px] text-[var(--text-muted)] tracking-wide">
                ══ ЗАКРЫТЫЙ АРХИВ СБОРОК И РЕЛИЗОВ ══
              </div>
            </div>
          </button>

          <!-- Auth / Add Repo controls -->
          <div class="flex items-center gap-2">
            ${authBlock}
          </div>
        </div>

        <!-- Search & Filters Row -->
        <div class="flex flex-col md:flex-row gap-2.5 md:items-center md:justify-between">
          <!-- Terminal Prompt Search -->
          <label class="relative flex items-center flex-1 max-w-md bg-[var(--bg)] border border-[var(--border)] focus-within:border-[var(--accent)] px-2.5 py-1.5 rounded-[2px]">
            <span class="font-mono-bbs text-xs text-[var(--accent)] mr-2 select-none">&gt;_</span>
            <input
              id="search-input"
              type="search"
              value="${escapeHtml(searchQuery)}"
              placeholder="Поиск по названию, описанию или @автору..."
              autocomplete="off"
              class="w-full bg-transparent text-sm font-mono-bbs text-[var(--text-strong)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </label>

          <!-- Filter Chips -->
          <div class="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              class="bbs-chip px-2.5 py-1.5 cursor-pointer"
              data-filter="all"
              data-active="${activeFilter === 'all'}"
            >Все</button>
            ${osChips}
            <button
              type="button"
              class="bbs-chip bbs-chip-amber px-2.5 py-1.5 inline-flex items-center gap-1.5 cursor-pointer"
              data-filter="updates"
              data-active="${activeFilter === 'updates'}"
            >
              <span>Обновления</span>
              ${
                updatableCount > 0
                  ? `<span class="px-1 bg-[var(--amber)] text-[#090909] font-bold text-[10px] leading-tight">${updatableCount}</span>`
                  : ''
              }
            </button>
            ${
              user && personalCount > 0
                ? `
                  <button
                    type="button"
                    class="bbs-chip px-2.5 py-1.5 inline-flex items-center gap-1.5 cursor-pointer"
                    data-filter="personal"
                    data-active="${activeFilter === 'personal'}"
                  >
                    <span>Личная полка</span>
                    <span class="text-[10px] opacity-80">[${personalCount}]</span>
                  </button>
                `
                : ''
            }
          </div>
        </div>

        ${
          activeDev
            ? `
              <div class="flex items-center justify-between gap-2 px-3 py-1.5 bg-[var(--accent-dim)] border border-[var(--border-strong)] font-mono-bbs text-xs">
                <span>
                  ФИЛЬТР АВТОРА: <strong class="text-[var(--accent)]">@${escapeHtml(activeDev)}</strong>
                </span>
                <button
                  type="button"
                  id="btn-clear-dev"
                  class="text-[var(--text-strong)] hover:text-[var(--accent)] cursor-pointer"
                >[СБРОСИТЬ ×]</button>
              </div>
            `
            : ''
        }
      </div>
    </header>
  `;
}
