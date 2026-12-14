import type { AuthUserProfile } from '../types';
import { escapeHtml, formatBytes } from '../lib/format';
import type { GitHubReleaseInspection, GitHubUserRepoSummary } from '../lib/github';
import { getAvailablePlatforms, getExtensionBadge, PLATFORM_MAP } from '../lib/platforms';

export interface AddRepoModalState {
  repoInput: string;
  customTitle: string;
  tagline: string;
  isPublic: boolean;
  ownedRepos: GitHubUserRepoSummary[];
  loadingOwnedRepos: boolean;
  inspecting: boolean;
  saving: boolean;
  error: string | null;
  inspection: GitHubReleaseInspection | null;
}

export function createInitialAddRepoState(): AddRepoModalState {
  return {
    repoInput: '',
    customTitle: '',
    tagline: '',
    isPublic: true,
    ownedRepos: [],
    loadingOwnedRepos: false,
    inspecting: false,
    saving: false,
    error: null,
    inspection: null,
  };
}

export function renderAddRepoModal(
  user: AuthUserProfile,
  state: AddRepoModalState
): string {
  const repoOptions = state.ownedRepos
    .map(
      (r) => `
      <option value="${escapeHtml(r.full_name)}" ${
        state.repoInput.toLowerCase() === r.full_name.toLowerCase() ? 'selected' : ''
      }>${escapeHtml(r.full_name)}${r.description ? ` — ${escapeHtml(r.description.slice(0, 48))}` : ''}</option>
    `
    )
    .join('');

  const previewHtml = state.inspection
    ? (() => {
        const ins = state.inspection;
        const platforms = getAvailablePlatforms(ins.release.downloads);
        const assetsList = platforms
          .flatMap((pid) =>
            ins.release.downloads[pid].map(
              (a) =>
                `<li class="flex items-center justify-between gap-2 text-[11px] font-mono-bbs">
                  <span class="truncate text-[var(--text)]">[${PLATFORM_MAP[pid].shortLabel}] ${escapeHtml(a.filename)}</span>
                  <span class="text-[var(--text-muted)] shrink-0">${escapeHtml(getExtensionBadge(a.filename))} · ${escapeHtml(formatBytes(a.size))}</span>
                </li>`
            )
          )
          .join('');

        return `
          <div class="p-3 bg-[var(--bg)] border border-[var(--accent)] space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <img src="${escapeHtml(ins.ownerAvatarUrl)}" alt="${escapeHtml(ins.ownerLogin)}" class="w-6 h-6 border border-[var(--border-strong)]" />
                <div class="font-mono-bbs text-xs truncate">
                  <span class="text-[var(--accent)]">✓ ПРОВЕРЕНО:</span>
                  <span class="text-[var(--text-strong)] ml-1">${escapeHtml(ins.repoFullName)}</span>
                </div>
              </div>
              <span class="font-mono-bbs text-xs text-[var(--accent)] shrink-0">[${escapeHtml(ins.release.version)}]</span>
            </div>
            <ul class="space-y-1 pt-2 border-t border-dashed border-[var(--border)]">
              ${assetsList}
            </ul>
          </div>
        `;
      })()
    : '';

  return `
    <div
      id="add-repo-backdrop"
      class="bbs-backdrop fixed inset-0 z-50 bg-black/80 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Добавить свой репозиторий"
    >
      <div class="bbs-panel w-full max-w-lg border-[var(--border-strong)] max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-4 py-3 bg-[var(--bg)] border-b border-[var(--border)] flex items-center justify-between shrink-0">
          <span class="font-mono-bbs text-xs text-[var(--accent)]">UPLOAD_NODE // ДОБАВИТЬ СВОЙ РЕПОЗИТОРИЙ</span>
          <button
            type="button"
            id="btn-close-add-repo"
            class="font-mono-bbs text-xs text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
          >[ESC ×]</button>
        </div>

        <form id="add-repo-form" class="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div class="p-2.5 bg-[var(--surface-2)] border border-[var(--border)] font-mono-bbs text-[11px] text-[var(--text-muted)]">
            Вы вошли как <strong class="text-[var(--accent)]">@${escapeHtml(user.username)}</strong>.
            Можно подключать только собственные публичные репозитории с опубликованными GitHub Releases.
          </div>

          <!-- Quick pick from own GitHub repos -->
          <div class="space-y-1.5">
            <label for="select-owned-repo" class="block font-mono-bbs text-xs text-[var(--text-muted)]">
              Выберите из ваших публичных репозиториев:
            </label>
            <select
              id="select-owned-repo"
              class="w-full px-3 py-2 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none font-mono-bbs text-xs text-[var(--text-strong)] rounded-[2px]"
              ${state.loadingOwnedRepos ? 'disabled' : ''}
            >
              <option value="">
                ${
                  state.loadingOwnedRepos
                    ? 'Загрузка ваших репозиториев с GitHub...'
                    : state.ownedRepos.length > 0
                      ? '— Выбрать репозиторий —'
                      : '— Публичные репозитории не найдены (введите вручную ниже) —'
                }
              </option>
              ${repoOptions}
            </select>
          </div>

          <!-- Manual input + Inspect -->
          <div class="space-y-1.5">
            <label for="input-repo-name" class="block font-mono-bbs text-xs text-[var(--text-muted)]">
              Или укажите вручную (<code class="text-[var(--accent)]">${escapeHtml(user.username)}/repo</code>):
            </label>
            <div class="flex gap-2">
              <input
                id="input-repo-name"
                type="text"
                value="${escapeHtml(state.repoInput)}"
                placeholder="${escapeHtml(user.username)}/my-app"
                class="flex-1 px-3 py-2 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none font-mono-bbs text-xs text-[var(--text-strong)] rounded-[2px]"
              />
              <button
                type="button"
                id="btn-inspect-repo"
                class="bbs-btn-secondary px-3 py-2 text-xs cursor-pointer whitespace-nowrap"
                ${state.inspecting ? 'disabled' : ''}
              >${state.inspecting ? 'Проверка...' : 'Проверить'}</button>
            </div>
          </div>

          ${
            state.error
              ? `
                <div class="p-3 bg-[var(--danger-dim)] border border-[var(--danger)] font-mono-bbs text-xs text-[var(--danger)]">
                  ✕ ${escapeHtml(state.error)}
                </div>
              `
              : ''
          }

          ${previewHtml}

          <!-- Optional Title & Tagline -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="input-custom-title" class="block font-mono-bbs text-xs text-[var(--text-muted)]">
                Название (опционально)
              </label>
              <input
                id="input-custom-title"
                type="text"
                value="${escapeHtml(state.customTitle)}"
                placeholder="${escapeHtml(state.inspection?.repoName || 'Как в репозитории')}"
                class="w-full px-3 py-2 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none font-mono-bbs text-xs text-[var(--text-strong)] rounded-[2px]"
              />
            </div>
            <div class="space-y-1">
              <label for="input-tagline" class="block font-mono-bbs text-xs text-[var(--text-muted)]">
                Краткое описание
              </label>
              <input
                id="input-tagline"
                type="text"
                value="${escapeHtml(state.tagline)}"
                placeholder="${escapeHtml(state.inspection?.repoDescription || 'В одну строку о приложении')}"
                class="w-full px-3 py-2 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none font-mono-bbs text-xs text-[var(--text-strong)] rounded-[2px]"
              />
            </div>
          </div>

          <!-- Visibility Selector -->
          <div class="space-y-1.5">
            <span class="block font-mono-bbs text-xs text-[var(--text-muted)]">Видимость в архиве:</span>
            <div class="grid grid-cols-2 gap-2">
              <label class="p-2.5 border cursor-pointer rounded-[2px] ${
                state.isPublic
                  ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }">
                <input
                  type="radio"
                  name="repo-visibility"
                  value="public"
                  class="sr-only"
                  ${state.isPublic ? 'checked' : ''}
                />
                <div class="font-mono-bbs text-xs font-semibold text-[var(--text-strong)]">Общий каталог</div>
                <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Видно всем гостям и друзьям</div>
              </label>
              <label class="p-2.5 border cursor-pointer rounded-[2px] ${
                !state.isPublic
                  ? 'border-[var(--amber)] bg-[var(--amber-dim)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }">
                <input
                  type="radio"
                  name="repo-visibility"
                  value="personal"
                  class="sr-only"
                  ${!state.isPublic ? 'checked' : ''}
                />
                <div class="font-mono-bbs text-xs font-semibold text-[var(--text-strong)]">Личная полка</div>
                <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Видно только вам после входа</div>
              </label>
            </div>
          </div>

          <div class="pt-2 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <button
              type="button"
              id="btn-cancel-add-repo"
              class="bbs-btn-secondary px-3 py-2 text-xs cursor-pointer"
            >Отмена</button>
            <button
              type="submit"
              id="btn-submit-repo"
              class="bbs-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              ${!state.inspection || state.saving ? 'disabled' : ''}
            >${state.saving ? 'Сохранение...' : 'Сохранить в архив'}</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export interface EditRepoModalState {
  repoId: string;
  repoFullName: string;
  customTitle: string;
  tagline: string;
  isPublic: boolean;
  saving: boolean;
  error: string | null;
}

export function renderEditRepoModal(state: EditRepoModalState): string {
  return `
    <div
      id="edit-repo-backdrop"
      class="bbs-backdrop fixed inset-0 z-50 bg-black/80 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Редактировать запись"
    >
      <div class="bbs-panel w-full max-w-lg border-[var(--border-strong)] max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-4 py-3 bg-[var(--bg)] border-b border-[var(--border)] flex items-center justify-between shrink-0">
          <span class="font-mono-bbs text-xs text-[var(--accent)]">EDIT_RECORD // ${escapeHtml(state.repoFullName)}</span>
          <button
            type="button"
            id="btn-close-edit-repo"
            class="font-mono-bbs text-xs text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
          >[ESC ×]</button>
        </div>

        <form id="edit-repo-form" class="p-4 sm:p-5 space-y-4 overflow-y-auto">
          ${
            state.error
              ? `
                <div class="p-3 bg-[var(--danger-dim)] border border-[var(--danger)] font-mono-bbs text-xs text-[var(--danger)]">
                  ✕ ${escapeHtml(state.error)}
                </div>
              `
              : ''
          }

          <div class="space-y-1.5">
            <label for="edit-custom-title" class="block font-mono-bbs text-xs text-[var(--text-muted)]">
              Название приложения:
            </label>
            <input
              id="edit-custom-title"
              type="text"
              value="${escapeHtml(state.customTitle)}"
              placeholder="Оставьте пустым, чтобы использовать имя репозитория"
              class="w-full px-3 py-2 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none font-mono-bbs text-xs text-[var(--text-strong)] rounded-[2px]"
            />
          </div>

          <div class="space-y-1.5">
            <label for="edit-tagline" class="block font-mono-bbs text-xs text-[var(--text-muted)]">
              Описание (можно с префиксом <code class="text-[var(--accent)]">[Категория] Текст</code>):
            </label>
            <textarea
              id="edit-tagline"
              rows="3"
              placeholder="[Утилиты] Краткое описание программы"
              class="w-full px-3 py-2 bg-[var(--bg)] border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none font-mono-bbs text-xs text-[var(--text-strong)] rounded-[2px] resize-y"
            >${escapeHtml(state.tagline)}</textarea>
          </div>

          <div class="space-y-1.5">
            <span class="block font-mono-bbs text-xs text-[var(--text-muted)]">Видимость в архиве:</span>
            <div class="grid grid-cols-2 gap-2">
              <label class="p-2.5 border cursor-pointer rounded-[2px] ${
                state.isPublic
                  ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }">
                <input
                  type="radio"
                  name="edit-repo-visibility"
                  value="public"
                  class="sr-only"
                  ${state.isPublic ? 'checked' : ''}
                />
                <div class="font-mono-bbs text-xs font-semibold text-[var(--text-strong)]">Общий каталог</div>
                <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Видно всем гостям и друзьям</div>
              </label>
              <label class="p-2.5 border cursor-pointer rounded-[2px] ${
                !state.isPublic
                  ? 'border-[var(--amber)] bg-[var(--amber-dim)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }">
                <input
                  type="radio"
                  name="edit-repo-visibility"
                  value="personal"
                  class="sr-only"
                  ${!state.isPublic ? 'checked' : ''}
                />
                <div class="font-mono-bbs text-xs font-semibold text-[var(--text-strong)]">Личная полка</div>
                <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Видно только вам после входа</div>
              </label>
            </div>
          </div>

          <div class="pt-2 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <button
              type="button"
              id="btn-cancel-edit-repo"
              class="bbs-btn-secondary px-3 py-2 text-xs cursor-pointer"
            >Отмена</button>
            <button
              type="submit"
              id="btn-submit-edit-repo"
              class="bbs-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              ${state.saving ? 'disabled' : ''}
            >${state.saving ? 'Сохранение...' : 'Сохранить изменения'}</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderSupabaseInfoModal(): string {
  return `
    <div
      id="supabase-info-backdrop"
      class="bbs-backdrop fixed inset-0 z-50 bg-black/80 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Автономный режим"
    >
      <div class="bbs-panel w-full max-w-md border-[var(--border-strong)] overflow-hidden">
        <div class="px-4 py-3 bg-[var(--bg)] border-b border-[var(--border)] flex items-center justify-between">
          <span class="font-mono-bbs text-xs text-[var(--accent)]">SYS_INFO // АВТОНОМНЫЙ РЕЖИМ</span>
          <button
            type="button"
            id="btn-close-sb-info"
            class="font-mono-bbs text-xs text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
          >[ESC ×]</button>
        </div>
        <div class="p-5 space-y-3 text-sm text-[var(--text)] leading-relaxed">
          <p>
            Сейчас магазин работает в автономном режиме и загружает релизы из статического <code class="font-mono-bbs text-[var(--accent)]">catalog.json</code>.
          </p>
          <p class="text-[var(--text-muted)] text-xs">
            Чтобы включить вход через GitHub и добавление собственных репозиториев друзей прямо из браузера, настройте бесплатный проект Supabase по инструкции <code class="font-mono-bbs text-[var(--text)]">supabase/SETUP.md</code> и укажите переменные <code class="font-mono-bbs text-[var(--text)]">VITE_SUPABASE_URL</code> и <code class="font-mono-bbs text-[var(--text)]">VITE_SUPABASE_ANON_KEY</code>.
          </p>
          <p class="text-[var(--text-muted)] text-xs">
            Либо добавляйте репозитории друзей в файл <code class="font-mono-bbs text-[var(--text)]">repos.json</code> в репозитории магазина — GitHub Action подтянет их релизы автоматически.
          </p>
          <div class="pt-2 flex justify-end">
            <button
              type="button"
              id="btn-ok-sb-info"
              class="bbs-btn-primary px-4 py-1.5 text-xs cursor-pointer"
            >Понятно</button>
          </div>
        </div>
      </div>
    </div>
  `;
}
