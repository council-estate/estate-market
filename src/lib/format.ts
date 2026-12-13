export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function formatRelativeTimeRu(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return 'дата неизвестна';

  const diffSec = Math.round((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return 'только что';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} ${pluralRu(diffMin, 'минуту', 'минуты', 'минут')} назад`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} ${pluralRu(diffHours, 'час', 'часа', 'часов')} назад`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} ${pluralRu(diffDays, 'день', 'дня', 'дней')} назад`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} ${pluralRu(diffMonths, 'месяц', 'месяца', 'месяцев')} назад`;

  const diffYears = Math.floor(diffDays / 365);
  return `${diffYears} ${pluralRu(diffYears, 'год', 'года', 'лет')} назад`;
}

export function formatShortDateRu(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '----.--.--';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

/**
 * Compares two version tags (e.g. "v1.2.0" vs "v1.10.0").
 * Returns > 0 if `latest` is newer than `installed`.
 */
export function compareVersions(installed: string, latest: string): number {
  const clean = (v: string) => v.trim().replace(/^[vV]/, '');
  const a = clean(installed);
  const b = clean(latest);
  if (a === b) return 0;

  const parse = (s: string) => {
    const [main, pre = ''] = s.split('-', 2);
    const nums = main.split('.').map((p) => {
      const n = Number.parseInt(p, 10);
      return Number.isNaN(n) ? 0 : n;
    });
    return { nums, pre };
  };

  const pa = parse(a);
  const pb = parse(b);
  const maxLen = Math.max(pa.nums.length, pb.nums.length);
  for (let i = 0; i < maxLen; i++) {
    const na = pa.nums[i] ?? 0;
    const nb = pb.nums[i] ?? 0;
    if (nb !== na) return nb - na;
  }

  // Stable release is newer than prerelease of same version
  if (pa.pre && !pb.pre) return 1;
  if (!pa.pre && pb.pre) return -1;
  if (pa.pre !== pb.pre) return pb.pre.localeCompare(pa.pre);

  return b !== a ? 1 : 0;
}

export function formatDownloadCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function padRight(str: string, length: number): string {
  return str.length >= length ? str : str + ' '.repeat(length - str.length);
}

/**
 * Strips version mentions like "v1.2.3", "(v1.2.3)", "- 1.2.3-beta.1" from app display titles.
 * Keeps legitimate numbers like "2048" or "TrackMon 3D" intact.
 */
export function stripVersionFromTitle(raw: string, fallback = ''): string {
  let text = (raw || '').trim();
  if (!text) return fallback;

  // Remove bracketed/parenthesized versions: (v1.2.3), [1.2.3-beta], (v2)
  text = text.replace(
    /[\s\-—–:|/]*[\(\[]\s*(?:v\d+(?:\.\d+)*|\d+\.\d+(?:\.\d+)*)(?:-[0-9a-zA-Z.+]+)?\s*[\)\]]/gi,
    ' '
  );

  // Remove standalone or separator-prefixed v-versions: v1.2.3, -v1.2.3, v2, v1.0.0-rc.1
  text = text.replace(
    /(?:^|[\s\-—–:|/]+)v\d+(?:\.\d+)*(?:-[0-9a-zA-Z.+]+)?(?=$|[\s\-—–:|/]+)/gi,
    ' '
  );

  // Remove dotted numeric versions without "v": 1.2.3, 1.2, 1.2.3-beta.1
  text = text.replace(
    /(?:^|[\s\-—–:|/]+)\d+\.\d+(?:\.\d+)*(?:-[0-9a-zA-Z.+]+)?(?=$|[\s\-—–:|/]+)/gi,
    ' '
  );

  text = text
    .replace(/^[\s\-—–:|/]+|[\s\-—–:|/]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return text || fallback || raw.trim();
}

export interface ParsedReleaseBody {
  description: string | null;
  category: string | null;
  notes: string;
}

/**
 * Extracts optional <!-- desc: ... --> and <!-- category: ... --> metadata markers
 * from a GitHub Release body and returns the clean changelog markdown.
 */
export function parseReleaseBodyMeta(rawBody: string): ParsedReleaseBody {
  let body = rawBody || '';
  let description: string | null = null;
  let category: string | null = null;

  body = body.replace(
    /<!--\s*(?:desc|description)\s*:\s*([\s\S]*?)\s*-->/gi,
    (_m, val: string) => {
      const cleaned = val.trim();
      if (cleaned && !description) description = cleaned;
      return '';
    }
  );

  body = body.replace(
    /<!--\s*category\s*:\s*([\s\S]*?)\s*-->/gi,
    (_m, val: string) => {
      const cleaned = val.trim();
      if (cleaned && !category) category = cleaned;
      return '';
    }
  );

  return {
    description,
    category,
    notes: body.trim(),
  };
}

/**
 * Extracts an optional leading "[Category] Description" prefix from a repo description.
 * Example: "[Утилиты] Быстрое отключение прокси" -> { category: "Утилиты", tagline: "Быстрое отключение прокси" }
 */
export function splitCategoryPrefix(rawTagline: string): {
  category: string | null;
  tagline: string;
} {
  const trimmed = (rawTagline || '').trim();
  const match = trimmed.match(/^\[([^\]\r\n]{1,32})\]\s*(.*)$/);
  if (!match) {
    return { category: null, tagline: trimmed };
  }
  return {
    category: match[1].trim() || null,
    tagline: match[2].trim(),
  };
}
