import type { PlatformConfig, PlatformId, ReleaseAsset } from '../types';

export const PLATFORMS: PlatformConfig[] = [
  {
    id: 'android',
    label: 'Android',
    shortLabel: 'APK',
    extensions: ['.apk'],
    primaryExt: 'APK',
  },
  {
    id: 'windows',
    label: 'Windows',
    shortLabel: 'WIN',
    extensions: ['.exe', '.msi'],
    primaryExt: 'EXE',
  },
  {
    id: 'linux',
    label: 'Linux',
    shortLabel: 'LNX',
    extensions: ['.appimage', '.deb', '.rpm'],
    primaryExt: 'LNX',
  },
  {
    id: 'macos',
    label: 'macOS',
    shortLabel: 'MAC',
    extensions: ['.dmg', '.pkg'],
    primaryExt: 'DMG',
  },
];

export const PLATFORM_MAP: Record<PlatformId, PlatformConfig> = {
  android: PLATFORMS[0],
  windows: PLATFORMS[1],
  linux: PLATFORMS[2],
  macos: PLATFORMS[3],
};

export function createEmptyDownloads(): Record<PlatformId, ReleaseAsset[]> {
  return {
    android: [],
    windows: [],
    linux: [],
    macos: [],
  };
}

export function isPlatformId(value: string | null | undefined): value is PlatformId {
  return value === 'android' || value === 'windows' || value === 'linux' || value === 'macos';
}

/**
 * Detects the client operating system via User-Agent Client Hints with UA fallback.
 */
export function detectClientOS(): PlatformId {
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string; mobile?: boolean };
  };

  const hint = (nav.userAgentData?.platform || '').toLowerCase();
  const ua = (navigator.userAgent || '').toLowerCase();

  if (hint.includes('android') || ua.includes('android')) {
    return 'android';
  }
  if (hint.includes('win') || ua.includes('windows')) {
    return 'windows';
  }
  if (hint.includes('mac') || ua.includes('macintosh') || ua.includes('mac os x')) {
    return 'macos';
  }
  if (hint.includes('linux') || ua.includes('linux') || ua.includes('x11')) {
    return 'linux';
  }
  return 'windows';
}

export function isDesktopOS(os: PlatformId): boolean {
  return os === 'windows' || os === 'linux' || os === 'macos';
}

export function matchAssetPlatform(filename: string): PlatformId | null {
  const lower = filename.toLowerCase();
  for (const platform of PLATFORMS) {
    if (platform.extensions.some((ext) => lower.endsWith(ext))) {
      return platform.id;
    }
  }
  return null;
}

export function getExtensionBadge(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.appimage')) return 'AppImage';
  if (lower.endsWith('.apk')) return 'APK';
  if (lower.endsWith('.exe')) return 'EXE';
  if (lower.endsWith('.msi')) return 'MSI';
  if (lower.endsWith('.deb')) return 'DEB';
  if (lower.endsWith('.rpm')) return 'RPM';
  if (lower.endsWith('.dmg')) return 'DMG';
  if (lower.endsWith('.pkg')) return 'PKG';
  const dot = filename.lastIndexOf('.');
  return dot !== -1 ? filename.slice(dot + 1).toUpperCase() : 'BIN';
}

export function normalizeDownloads(
  raw: Partial<Record<PlatformId, ReleaseAsset | ReleaseAsset[] | null>> | undefined
): Record<PlatformId, ReleaseAsset[]> {
  const result = createEmptyDownloads();
  if (!raw) return result;

  for (const platform of PLATFORMS) {
    const val = raw[platform.id];
    if (!val) continue;
    result[platform.id] = Array.isArray(val) ? val.filter(Boolean) : [val];
  }
  return result;
}

export function getAvailablePlatforms(downloads: Record<PlatformId, ReleaseAsset[]>): PlatformId[] {
  return PLATFORMS.map((p) => p.id).filter((id) => downloads[id].length > 0);
}

export function getTotalDownloadCount(downloads: Record<PlatformId, ReleaseAsset[]>): number {
  let total = 0;
  for (const platform of PLATFORMS) {
    for (const asset of downloads[platform.id]) {
      total += asset.download_count || 0;
    }
  }
  return total;
}

export function pickPrimaryAsset(
  downloads: Record<PlatformId, ReleaseAsset[]>,
  preferredOS: PlatformId
): { platform: PlatformId; asset: ReleaseAsset } | null {
  if (downloads[preferredOS]?.length > 0) {
    return { platform: preferredOS, asset: downloads[preferredOS][0] };
  }
  for (const p of PLATFORMS) {
    if (downloads[p.id]?.length > 0) {
      return { platform: p.id, asset: downloads[p.id][0] };
    }
  }
  return null;
}
