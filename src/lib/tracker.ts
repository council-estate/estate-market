import type { PlatformId, TrackedDownload, UpdateStatus } from '../types';
import { compareVersions } from './format';

const STORAGE_KEY = 'estate_market_downloads_v1';

export type TrackerMap = Record<string, TrackedDownload>;

export function loadTrackedDownloads(): TrackerMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as TrackerMap) : {};
  } catch {
    return {};
  }
}

export function recordDownload(
  appId: string,
  version: string,
  platform: PlatformId,
  filename: string
): TrackerMap {
  const current = loadTrackedDownloads();
  current[appId] = {
    version,
    downloadedAt: Date.now(),
    platform,
    filename,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore quota errors
  }
  return current;
}

export function clearTrackedDownload(appId: string): TrackerMap {
  const current = loadTrackedDownloads();
  delete current[appId];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
  return current;
}

export function getUpdateStatus(
  appId: string,
  latestVersion: string,
  tracker: TrackerMap
): UpdateStatus {
  const record = tracker[appId];
  if (!record) {
    return { hasUpdate: false, latestVersion };
  }
  const hasUpdate = compareVersions(record.version, latestVersion) > 0;
  return {
    hasUpdate,
    installedVersion: record.version,
    latestVersion,
    downloadedAt: record.downloadedAt,
  };
}
