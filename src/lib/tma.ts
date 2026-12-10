interface TelegramWebApp {
  initData?: string;
  colorScheme?: 'dark' | 'light';
  themeParams?: Record<string, string | undefined>;
  ready: () => void;
  expand: () => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
    TelegramWebviewProxy?: unknown;
  }
}

let activeWebApp: TelegramWebApp | null = null;
let backButtonHandler: (() => void) | null = null;

function hasTelegramEnvironmentHints(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Telegram?.WebApp?.initData) return true;
  if (window.TelegramWebviewProxy) return true;
  const search = window.location.search + window.location.hash;
  return search.includes('tgWebAppData=') || search.includes('tgWebAppPlatform=');
}

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Telegram WebApp SDK'));
    document.head.appendChild(script);
  });
}

function applyTelegramThemeVars(tg: TelegramWebApp): void {
  const params = tg.themeParams || {};
  const root = document.documentElement;
  root.dataset.tma = '1';

  const map: Record<string, string> = {
    bg_color: '--tg-theme-bg-color',
    secondary_bg_color: '--tg-theme-secondary-bg-color',
    text_color: '--tg-theme-text-color',
    hint_color: '--tg-theme-hint-color',
    link_color: '--tg-theme-link-color',
    button_color: '--tg-theme-button-color',
    button_text_color: '--tg-theme-button-text-color',
  };

  for (const [key, cssVar] of Object.entries(map)) {
    const val = params[key];
    if (val) {
      root.style.setProperty(cssVar, val);
    }
  }
}

export async function initTelegramMiniAppIfNeeded(): Promise<boolean> {
  if (!hasTelegramEnvironmentHints()) return false;

  try {
    if (!window.Telegram?.WebApp) {
      await loadScriptOnce('https://telegram.org/js/telegram-web-app.js');
    }
    const tg = window.Telegram?.WebApp;
    if (!tg || !tg.initData) return false;

    activeWebApp = tg;
    tg.ready();
    tg.expand();
    applyTelegramThemeVars(tg);
    return true;
  } catch {
    return false;
  }
}

export function syncTelegramBackButton(visible: boolean, onBack: () => void): void {
  const btn = activeWebApp?.BackButton;
  if (!btn) return;

  if (backButtonHandler) {
    btn.offClick(backButtonHandler);
    backButtonHandler = null;
  }

  if (visible) {
    backButtonHandler = onBack;
    btn.onClick(onBack);
    btn.show();
  } else {
    btn.hide();
  }
}
