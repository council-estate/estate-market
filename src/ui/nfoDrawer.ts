import type { AppEntry, AuthUserProfile, PlatformId, UpdateStatus } from '../types';
import {
  escapeHtml,
  formatBytes,
  formatDownloadCount,
  formatRelativeTimeRu,
  formatShortDateRu,
} from '../lib/format';
import { renderSafeMarkdown } from '../lib/markdown';
import {
  getAvailablePlatforms,
  getExtensionBadge,
  getTotalDownloadCount,
  isDesktopOS,
  PLATFORM_MAP,
} from '../lib/platforms';

export interface NfoDrawerProps {
  app: AppEntry;
  detectedOS: PlatformId;
  updateStatus: UpdateStatus;
  user: AuthUserProfile | null;
}

export function renderNfoDrawer({
  app,
  detectedOS,
  updateStatus,
  user,
}: NfoDrawerProps): string {
  const platforms = getAvailablePlatforms(app.downloads);
  const totalDownloads = getTotalDownloadCount(app.downloads);
  const desktop = isDesktopOS(detectedOS);
  const isOwnerRecord = Boolean(
    user &&
      app.repo_record_id &&
      app.author.username.toLowerCase() === user.username.toLowerCase()
  );

  const sourceLabel =
    app.source === 'personal'
      ? 'ЛИЧНАЯ ПОЛКА'
      : app.author_badge
        ? app.author_badge.badge.toUpperCase()
        : app.source === 'community'
          ? 'РЕПОЗИТОРИЙ УЧАСТНИКА'
          : 'ОСНОВНОЙ КАТАЛОГ';

  const platformNames =
    platforms.length > 0 ? platforms.map((p) => PLATFORM_MAP[p].shortLabel).join(' / ') : 'НЕТ';

  const nfoAsciiHeader = [
    '╔════════════════════════════════════════════════════════════╗',
    '║  ESTATE.MARKET // RELEASE INFORMATION (.NFO)               ║',
    '╠════════════════════════════════════════════════════════════╣',
    `║  РЕЛИЗ     : ${app.name}`,
    `║  ВЕРСИЯ    : ${app.version} (${formatShortDateRu(app.published_at)})`,
    ...(app.category ? [`║  КАТЕГОРИЯ : ${app.category}`] : []),
    `║  АВТОР     : ${app.author.display_name} (@${app.author.username})`,
    `║  ПЛАТФОРМЫ : ${platformNames}`,
    `║  ИСТОЧНИК  : ${sourceLabel}`,
    `║  ЗАГРУЗКИ  : ${totalDownloads} (GitHub Releases CDN)`,
    '╚════════════════════════════════════════════════════════════╝',
  ].join('\n');

  const assetsSection =
    platforms.length > 0
      ? platforms
          .map((platformId) => {
            const pCfg = PLATFORM_MAP[platformId];
            const assets = app.downloads[platformId];
            return `
              <div class="border border-[var(--border)] bg-[var(--bg)] rounded-[2px] overflow-hidden">
                <div class="px-3 py-1.5 bg-[var(--surface-2)] border-b border-[var(--border)] flex items-center justify-between font-mono-bbs text-xs">
                  <span class="text-[var(--accent)] font-semibold">[${pCfg.shortLabel}] ${pCfg.label}</span>
                  ${
                    platformId === detectedOS
                      ? '<span class="text-[10px] text-[var(--accent)]">● ВАША ОС</span>'
                      : ''
                  }
                </div>
                <div class="divide-y divide-[var(--border)]">
                  ${assets
                    .map(
                      (asset) => `
                      <div class="p-3 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="min-w-0">
                            <div class="font-mono-bbs text-xs text-[var(--text-strong)] break-all">
                              ${escapeHtml(asset.filename)}
                            </div>
                            <div class="font-mono-bbs text-[11px] text-[var(--text-muted)] mt-0.5 flex items-center gap-3">
                              <span>${escapeHtml(formatBytes(asset.size))}</span>
                              <span>↓ ${formatDownloadCount(asset.download_count)}</span>
                            </div>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            ${
                              desktop && platformId === 'android'
                                ? `
                                  <button
                                    type="button"
                                    class="bbs-btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
                                    data-open-qr-asset="${escapeHtml(app.id)}"
                                    data-qr-url="${escapeHtml(asset.url)}"
                                    data-qr-filename="${escapeHtml(asset.filename)}"
                                    data-qr-size="${asset.size}"
                                    title="Открыть QR-код для установки на Android"
                                  >QR</button>
                                `
                                : ''
                            }
                            <a
                              href="${escapeHtml(asset.url)}"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="bbs-btn-primary px-3 py-1.5 text-xs no-underline inline-flex items-center gap-1"
                              data-download-app="${escapeHtml(app.id)}"
                              data-download-version="${escapeHtml(app.version)}"
                              data-download-platform="${platformId}"
                              data-download-filename="${escapeHtml(asset.filename)}"
                            >↓ ${escapeHtml(getExtensionBadge(asset.filename))}</a>
                          </div>
                        </div>

                        ${
                          asset.sha256
                            ? `
                              <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[var(--surface)] border border-dashed border-[var(--border)] font-mono-bbs text-[11px]">
                                <div class="truncate text-[var(--text-muted)]">
                                  <span class="text-[var(--accent)]">SHA-256:</span>
                                  <span class="text-[var(--text)] ml-1">${escapeHtml(asset.sha256)}</span>
                                </div>
                                <button
                                  type="button"
                                  class="text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                                  data-copy-text="${escapeHtml(asset.sha256)}"
                                >[КОПИРОВАТЬ]</button>
                              </div>
                            `
                            : ''
                        }
                      </div>
                    `
                    )
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')
      : `
        <div class="p-4 border border-[var(--border)] bg-[var(--bg)] font-mono-bbs text-xs text-[var(--text-muted)]">
          ${escapeHtml(app.fetch_error || 'Поддерживаемые бинарные файлы в последнем релизе не обнаружены.')}
        </div>
      `;

  return `
    <div
      id="nfo-backdrop"
      class="bbs-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-[1px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Подробности релиза ${escapeHtml(app.name)}"
    >
      <div class="bbs-drawer w-full max-w-2xl bg-[var(--surface)] border-l border-[var(--border-strong)] h-full flex flex-col overflow-hidden">
        <!-- Drawer Top Bar -->
        <div class="px-4 py-3 bg-[var(--bg)] border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
          <div class="font-mono-bbs text-xs text-[var(--accent)] truncate">
            FILE_ID.NFO :: ${escapeHtml(app.id.toUpperCase())} [${escapeHtml(app.version)}]
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              id="btn-share-app"
              class="bbs-btn-secondary px-2.5 py-1 text-xs cursor-pointer"
              data-share-app="${escapeHtml(app.id)}"
            >Поделиться</button>
            <button
              type="button"
              id="btn-close-nfo"
              class="bbs-btn-secondary px-2.5 py-1 text-xs cursor-pointer hover:text-[var(--danger)]"
              aria-label="Закрыть окно"
            >[ESC ×]</button>
          </div>
        </div>

        <!-- Drawer Scrollable Body -->
        <div class="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          <!-- Classic ASCII NFO Header -->
          <pre class="p-3 bg-[var(--bg)] border border-[var(--border)] font-mono-bbs text-[11px] sm:text-xs text-[var(--accent)] overflow-x-auto leading-snug select-all">${escapeHtml(nfoAsciiHeader)}</pre>

          ${
            app.tagline
              ? `
                <section class="space-y-1.5">
                  <h3 class="font-mono-bbs text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    ── Описание ──
                  </h3>
                  <p class="p-3 bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] leading-relaxed m-0">
                    ${escapeHtml(app.tagline)}
                  </p>
                </section>
              `
              : ''
          }

          ${
            updateStatus.hasUpdate
              ? `
                <div class="px-3 py-2 bg-[var(--amber-dim)] border border-[var(--amber)] font-mono-bbs text-xs text-[var(--amber)]">
                  ▲ У вас отмечена версия ${escapeHtml(updateStatus.installedVersion || '')}. Вышла новая сборка ${escapeHtml(updateStatus.latestVersion)}.
                </div>
              `
              : ''
          }

          <!-- Author & Links Bar -->
          <div class="p-3 bg-[var(--bg)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <img
                src="${escapeHtml(app.author.avatar_url)}"
                alt="${escapeHtml(app.author.username)}"
                class="w-9 h-9 border border-[var(--border-strong)] object-cover"
              />
              <div class="min-w-0">
                <div class="font-mono-bbs text-sm font-semibold text-[var(--text-strong)] truncate">
                  ${escapeHtml(app.author.display_name)}
                </div>
                <div class="font-mono-bbs text-xs text-[var(--text-muted)] flex items-center gap-2 flex-wrap">
                  <a
                    href="${escapeHtml(app.author.profile_url)}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="hover:text-[var(--accent)] no-underline"
                  >@${escapeHtml(app.author.username)} ↗</a>
                  <span>·</span>
                  <span>${escapeHtml(formatRelativeTimeRu(app.published_at))}</span>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                class="bbs-btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
                data-filter-dev-from-drawer="${escapeHtml(app.author.username)}"
              >Все релизы автора</button>
              ${
                app.release_url
                  ? `
                    <a
                      href="${escapeHtml(app.release_url)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="bbs-btn-secondary px-2.5 py-1.5 text-xs no-underline"
                    >GitHub Release ↗</a>
                  `
                  : ''
              }
            </div>
          </div>

          ${
            isOwnerRecord && app.repo_record_id
              ? `
                <div class="p-3 bg-[var(--surface-2)] border border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-2 font-mono-bbs text-xs">
                  <span class="text-[var(--text-muted)]">УПРАВЛЕНИЕ ЗАПИСЬЮ:</span>
                  <div class="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      class="bbs-btn-secondary px-2.5 py-1 text-xs cursor-pointer text-[var(--accent)] border-[var(--border-strong)]"
                      data-edit-repo="${escapeHtml(app.repo_record_id)}"
                    >Редактировать</button>
                    <button
                      type="button"
                      class="bbs-btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                      data-toggle-repo-visibility="${escapeHtml(app.repo_record_id)}"
                      data-next-public="${app.is_public ? 'false' : 'true'}"
                    >${app.is_public ? 'Перенести в личную полку' : 'Опубликовать для всех'}</button>
                    <button
                      type="button"
                      class="bbs-btn-secondary px-2.5 py-1 text-xs cursor-pointer text-[var(--danger)] border-[var(--danger)]"
                      data-delete-repo="${escapeHtml(app.repo_record_id)}"
                    >Удалить</button>
                  </div>
                </div>
              `
              : ''
          }

          <!-- Binary Downloads & Checksums -->
          <section class="space-y-2.5">
            <h3 class="font-mono-bbs text-xs uppercase tracking-wider text-[var(--text-muted)]">
              ── Файлы релиза и контрольные суммы ──
            </h3>
            <div class="space-y-3">
              ${assetsSection}
            </div>
          </section>

          <!-- Rendered Markdown Changelog -->
          <section class="space-y-2">
            <h3 class="font-mono-bbs text-xs uppercase tracking-wider text-[var(--text-muted)]">
              ── История изменений (CHANGELOG) ──
            </h3>
            <div class="p-4 bg-[var(--bg)] border border-[var(--border)] nfo-markdown">
              ${renderSafeMarkdown(app.notes)}
            </div>
          </section>
        </div>
      </div>
    </div>
  `;
}
