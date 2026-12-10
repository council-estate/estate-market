import QRCode from 'qrcode';
import { escapeHtml, formatBytes } from '../lib/format';

export interface QrModalData {
  appId: string;
  appName: string;
  version: string;
  filename: string;
  url: string;
  size: number;
}

export function renderQrModal(data: QrModalData): string {
  return `
    <div
      id="qr-backdrop"
      class="bbs-backdrop fixed inset-0 z-50 bg-black/80 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR-код для скачивания APK"
    >
      <div class="bbs-panel w-full max-w-sm border-[var(--border-strong)] overflow-hidden">
        <div class="px-4 py-2.5 bg-[var(--bg)] border-b border-[var(--border)] flex items-center justify-between">
          <span class="font-mono-bbs text-xs text-[var(--accent)]">QR_HANDOFF // ANDROID APK</span>
          <button
            type="button"
            id="btn-close-qr"
            class="font-mono-bbs text-xs text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
          >[ESC ×]</button>
        </div>

        <div class="p-5 flex flex-col items-center text-center space-y-4">
          <div>
            <div class="font-mono-bbs text-sm font-bold text-[var(--text-strong)]">
              ${escapeHtml(data.appName)} <span class="text-[var(--accent)]">[${escapeHtml(data.version)}]</span>
            </div>
            <div class="font-mono-bbs text-[11px] text-[var(--text-muted)] mt-1 break-all">
              ${escapeHtml(data.filename)} · ${escapeHtml(formatBytes(data.size))}
            </div>
          </div>

          <div class="p-3 bg-white border-2 border-[var(--accent)] inline-block">
            <canvas id="qr-canvas" width="220" height="220" class="block"></canvas>
          </div>

          <p class="text-xs text-[var(--text-muted)] leading-relaxed">
            Наведите камеру смартфона на QR-код, чтобы скачать и установить <code class="font-mono-bbs text-[var(--text)]">.apk</code> напрямую с GitHub Releases.
          </p>

          <div class="w-full flex gap-2">
            <button
              type="button"
              class="bbs-btn-secondary flex-1 px-3 py-2 text-xs cursor-pointer"
              data-copy-text="${escapeHtml(data.url)}"
            >Копировать ссылку</button>
            <a
              href="${escapeHtml(data.url)}"
              target="_blank"
              rel="noopener noreferrer"
              class="bbs-btn-primary px-3 py-2 text-xs no-underline"
              data-download-app="${escapeHtml(data.appId)}"
              data-download-version="${escapeHtml(data.version)}"
              data-download-platform="android"
              data-download-filename="${escapeHtml(data.filename)}"
            >↓ APK</a>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function paintQrCanvas(url: string): Promise<void> {
  const canvas = document.getElementById('qr-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  await QRCode.toCanvas(canvas, url, {
    width: 220,
    margin: 1,
    color: {
      dark: '#061108',
      light: '#ffffff',
    },
  });
}
