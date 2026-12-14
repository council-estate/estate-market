import type { AppEntry, PlatformId, UpdateStatus } from '../types';
import {
  escapeHtml,
  formatBytes,
  formatDownloadCount,
  formatRelativeTimeRu,
} from '../lib/format';
import {
  getAvailablePlatforms,
  getExtensionBadge,
  getTotalDownloadCount,
  isDesktopOS,
  pickPrimaryAsset,
  PLATFORM_MAP,
  PLATFORMS,
} from '../lib/platforms';

export interface AppCardProps {
  app: AppEntry;
  detectedOS: PlatformId;
  updateStatus: UpdateStatus;
  index: number;
}

export function renderAppCard({ app, detectedOS, updateStatus, index }: AppCardProps): string {
  const availablePlatforms = getAvailablePlatforms(app.downloads);
  const primary = pickPrimaryAsset(app.downloads, detectedOS);
  const totalDownloads = getTotalDownloadCount(app.downloads);
  const androidAsset = app.downloads.android[0] || null;
  const showDesktopQr = isDesktopOS(detectedOS) && androidAsset !== null;
  const recordNum = String(index + 1).padStart(2, '0');

  const badgeStyleClass = (style: 'green' | 'cyan' | 'amber'): string => {
    if (style === 'green') {
      return 'border-[var(--border-strong)] text-[var(--accent)] bg-[var(--accent-dim)]';
    }
    if (style === 'amber') {
      return 'border-[var(--amber)] text-[var(--amber)] bg-[var(--amber-dim)]';
    }
    return 'border-[var(--cyan)] text-[var(--cyan)] bg-[var(--cyan-dim)]';
  };

  const sourceTag =
    app.source === 'personal'
      ? '<span class="font-mono-bbs text-[10px] px-1.5 py-0.5 border border-[var(--amber)] text-[var(--amber)] bg-[var(--amber-dim)]">ЛИЧНАЯ ПОЛКА</span>'
      : app.author_badge
        ? `<span class="font-mono-bbs text-[10px] px-1.5 py-0.5 border uppercase ${badgeStyleClass(app.author_badge.badgeStyle)}">${escapeHtml(app.author_badge.badge)}</span>`
        : app.source === 'community'
          ? '<span class="font-mono-bbs text-[10px] px-1.5 py-0.5 border border-[var(--cyan)] text-[var(--cyan)] bg-[var(--cyan-dim)]">УЧАСТНИК</span>'
          : '<span class="font-mono-bbs text-[10px] px-1.5 py-0.5 border border-[var(--border-strong)] text-[var(--accent)] bg-[var(--accent-dim)]">ОСНОВНОЙ</span>';

  const platformBadges = PLATFORMS.map((p) => {
    const count = app.downloads[p.id].length;
    if (count === 0) return '';
    const isNative = p.id === detectedOS;
    return `
      <span
        class="font-mono-bbs text-[10px] px-1.5 py-0.5 border ${
          isNative
            ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-dim)]'
            : 'border-[var(--border)] text-[var(--text-muted)] bg-[var(--bg)]'
        }"
        title="${p.label}: ${count} ${count === 1 ? 'файл' : 'файла'}"
      >${p.shortLabel}</span>
    `;
  }).join('');

  // Collect secondary assets (everything other than the primary chosen asset)
  const secondaryAssets: Array<{ platform: PlatformId; filename: string; url: string; size: number }> = [];
  for (const p of availablePlatforms) {
    for (const a of app.downloads[p]) {
      if (primary && a.url === primary.asset.url && p === primary.platform) continue;
      secondaryAssets.push({ platform: p, filename: a.filename, url: a.url, size: a.size });
    }
  }

  const updateBanner = updateStatus.hasUpdate
    ? `
      <div class="px-3 py-1.5 bg-[var(--amber-dim)] border-b border-[var(--amber)] font-mono-bbs text-[11px] text-[var(--amber)] flex items-center justify-between gap-2">
        <span>▲ ДОСТУПНО ОБНОВЛЕНИЕ: ${escapeHtml(updateStatus.installedVersion || '')} → ${escapeHtml(updateStatus.latestVersion)}</span>
      </div>
    `
    : updateStatus.installedVersion
      ? `
        <div class="px-3 py-1 bg-[var(--accent-dim)] border-b border-[var(--border)] font-mono-bbs text-[10px] text-[var(--accent)] flex items-center justify-between">
          <span>✓ СКАЧАНО: ${escapeHtml(updateStatus.installedVersion)} (АКТУАЛЬНО)</span>
        </div>
      `
      : '';

  const primaryCta = primary
    ? `
      <a
        href="${escapeHtml(primary.asset.url)}"
        target="_blank"
        rel="noopener noreferrer"
        class="bbs-btn-primary flex-1 px-3 py-2 text-xs text-center inline-flex items-center justify-center gap-2 no-underline"
        data-download-app="${escapeHtml(app.id)}"
        data-download-version="${escapeHtml(app.version)}"
        data-download-platform="${primary.platform}"
        data-download-filename="${escapeHtml(primary.asset.filename)}"
      >
        <span>↓ Скачать ${escapeHtml(getExtensionBadge(primary.asset.filename))}</span>
        <span class="opacity-75">· ${escapeHtml(formatBytes(primary.asset.size))}</span>
      </a>
    `
    : `
      <button
        type="button"
        disabled
        class="bbs-btn-secondary flex-1 px-3 py-2 text-xs opacity-50 cursor-not-allowed"
      >${app.fetch_error ? 'Релиз недоступен' : 'Нет бинарников'}</button>
    `;

  const secondaryRow =
    secondaryAssets.length > 0
      ? `
        <div class="mt-2 flex flex-wrap gap-1.5 items-center">
          <span class="font-mono-bbs text-[10px] text-[var(--text-muted)]">ТАКЖЕ:</span>
          ${secondaryAssets
            .slice(0, 4)
            .map(
              (s) => `
              <a
                href="${escapeHtml(s.url)}"
                target="_blank"
                rel="noopener noreferrer"
                class="font-mono-bbs text-[11px] px-2 py-0.5 border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] no-underline transition-colors"
                data-download-app="${escapeHtml(app.id)}"
                data-download-version="${escapeHtml(app.version)}"
                data-download-platform="${s.platform}"
                data-download-filename="${escapeHtml(s.filename)}"
                title="${escapeHtml(PLATFORM_MAP[s.platform].label)}: ${escapeHtml(s.filename)} (${escapeHtml(formatBytes(s.size))})"
              >${escapeHtml(getExtensionBadge(s.filename))} · ${escapeHtml(formatBytes(s.size))}</a>
            `
            )
            .join('')}
        </div>
      `
      : '';

  return `
    <article
      class="bbs-card flex flex-col justify-between overflow-hidden ${updateStatus.hasUpdate ? 'bbs-card-updatable' : ''}"
      data-app-card="${escapeHtml(app.id)}"
    >
      <div>
        <!-- Top Filebase Record Strip -->
        <div class="px-3 py-1.5 bg-[var(--surface-2)] border-b border-[var(--border)] flex items-center justify-between gap-2 font-mono-bbs text-[11px] text-[var(--text-muted)]">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[var(--accent)]">#${recordNum}</span>
            ${sourceTag}
            ${app.category ? `<span class="truncate hidden sm:inline">// ${escapeHtml(app.category)}</span>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-[var(--text-strong)] font-semibold">[${escapeHtml(app.version)}]</span>
          </div>
        </div>

        ${updateBanner}

        <!-- Main Card Body -->
        <div class="p-4">
          <div class="flex items-start justify-between gap-3">
            <button
              type="button"
              class="text-left group cursor-pointer min-w-0"
              data-open-nfo="${escapeHtml(app.id)}"
            >
              <h2 class="font-mono-bbs text-base font-bold text-[var(--text-strong)] group-hover:text-[var(--accent)] transition-colors truncate">
                ${escapeHtml(app.name)}
              </h2>
            </button>
            <div class="flex items-center gap-1 shrink-0">
              ${platformBadges}
            </div>
          </div>

          <p class="mt-2 text-sm text-[var(--text-muted)] leading-relaxed line-clamp-2 min-h-[2.6rem]">
            ${escapeHtml(app.tagline || app.fetch_error || 'Описание не указано.')}
          </p>

          <!-- Developer Attribution & Telemetry Row -->
          <div class="mt-3 pt-3 border-t border-dashed border-[var(--border)] flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2 min-w-0">
              <img
                src="${escapeHtml(app.author.avatar_url)}"
                alt="${escapeHtml(app.author.username)}"
                class="w-6 h-6 object-cover border border-[var(--border-strong)] bg-[var(--bg)] shrink-0"
                loading="lazy"
              />
              <div class="min-w-0 flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  class="font-mono-bbs text-xs text-[var(--text)] hover:text-[var(--accent)] truncate cursor-pointer"
                  data-filter-dev="${escapeHtml(app.author.username)}"
                  title="Показать все релизы @${escapeHtml(app.author.username)}"
                >${escapeHtml(app.author.display_name)}</button>
                <a
                  href="${escapeHtml(app.author.profile_url)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="font-mono-bbs text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] no-underline"
                  title="Открыть профиль GitHub"
                >@${escapeHtml(app.author.username)}</a>
              </div>
            </div>

            <div class="font-mono-bbs text-[11px] text-[var(--text-muted)] flex items-center gap-2.5 shrink-0">
              <span title="Дата публикации">${escapeHtml(formatRelativeTimeRu(app.published_at))}</span>
              <span title="Всего скачиваний">↓ ${formatDownloadCount(totalDownloads)}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Card Actions Footer -->
      <div class="px-4 pb-4 pt-1">
        <div class="flex items-stretch gap-2">
          ${primaryCta}
          ${
            showDesktopQr && androidAsset
              ? `
                <button
                  type="button"
                  class="bbs-btn-secondary px-2.5 py-2 text-xs cursor-pointer inline-flex items-center justify-center gap-1"
                  data-open-qr="${escapeHtml(app.id)}"
                  title="QR-код для быстрой установки APK на телефон"
                  aria-label="QR-код для APK"
                >
                  <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
                    <rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM17 17h4v4h-4zM14 20h2"/>
                  </svg>
                  <span class="hidden sm:inline">QR</span>
                </button>
              `
              : ''
          }
          <button
            type="button"
            class="bbs-btn-secondary px-3 py-2 text-xs cursor-pointer whitespace-nowrap"
            data-open-nfo="${escapeHtml(app.id)}"
            title="Открыть .NFO релиза, список изменений и SHA-256"
          >.NFO</button>
        </div>
        ${secondaryRow}
      </div>
    </article>
  `;
}
