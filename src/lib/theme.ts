const THEME_KEY = 'estate_market_theme';
const CRT_KEY = 'estate_market_crt';

export type ThemeMode = 'dark' | 'light';

export function getSavedTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'dark';
}

export function applyTheme(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'dark' ? '#080b09' : '#f1f3ec');
  }
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore
  }
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = getSavedTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

export function getCrtEnabled(): boolean {
  try {
    const saved = localStorage.getItem(CRT_KEY);
    if (saved === '0') return false;
  } catch {
    // ignore
  }
  return true;
}

export function applyCrt(enabled: boolean): void {
  document.documentElement.dataset.crt = enabled ? 'on' : 'off';
  try {
    localStorage.setItem(CRT_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function toggleCrt(): boolean {
  const next = !getCrtEnabled();
  applyCrt(next);
  return next;
}
