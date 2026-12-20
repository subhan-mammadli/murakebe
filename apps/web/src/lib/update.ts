import { useSyncExternalStore } from 'react';

/**
 * Update check against GitHub releases.
 *
 * The web layer only *checks* and hands the URL to the native layer, which
 * downloads the APK and opens Android's installer. Android never installs
 * silently: the user confirms the install screen once. Nothing about the user
 * is sent; the request is the same public releases endpoint anyone can open.
 */

export const RELEASES_URL = 'https://api.github.com/repos/subhan-mammadli/murakebe/releases/latest';
export const RELEASES_PAGE = 'https://github.com/subhan-mammadli/murakebe/releases/latest';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const STORAGE_KEY = 'murakebe-update-check';

export type UpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'current'; version: string }
  | { kind: 'available'; version: string; url: string; notes: string | null }
  | { kind: 'error' };

interface ReleaseAsset {
  name?: unknown;
  browser_download_url?: unknown;
}

interface Release {
  tag_name?: unknown;
  body?: unknown;
  assets?: unknown;
}

interface StoredCheck {
  checkedAt: number;
  version: string;
  url: string;
  notes: string | null;
}

let state: UpdateStatus = { kind: 'idle' };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUpdateStatus(): UpdateStatus {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => ({ kind: 'idle' }) as const,
  );
}

/** `0.1.5` vs `v0.1.4` -> positive when the first is newer. */
export function compareVersions(left: string, right: string): number {
  const parse = (value: string) =>
    value
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => Number.parseInt(part.replace(/[^0-9].*$/, ''), 10) || 0);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function currentVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
}

function readCheck(): StoredCheck | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCheck>;
    if (typeof parsed.checkedAt !== 'number' || typeof parsed.version !== 'string') return null;
    return {
      checkedAt: parsed.checkedAt,
      version: parsed.version,
      url: typeof parsed.url === 'string' ? parsed.url : RELEASES_PAGE,
      notes: typeof parsed.notes === 'string' ? parsed.notes : null,
    };
  } catch {
    return null;
  }
}

function parseRelease(release: Release): StoredCheck | null {
  const tag = typeof release.tag_name === 'string' ? release.tag_name : null;
  if (!tag) return null;
  const assets = Array.isArray(release.assets) ? (release.assets as ReleaseAsset[]) : [];
  const apk = assets.find(
    (asset) => asset.name === 'murakebe.apk' && typeof asset.browser_download_url === 'string',
  );
  return {
    checkedAt: Date.now(),
    version: tag.replace(/^v/i, ''),
    url: typeof apk?.browser_download_url === 'string' ? apk.browser_download_url : RELEASES_PAGE,
    notes: typeof release.body === 'string' ? release.body.slice(0, 4000) : null,
  };
}

/** Fetch the latest release; the result is kept for a day. */
export async function checkForUpdate(force = false): Promise<UpdateStatus> {
  const stored = readCheck();
  if (!force && stored && Date.now() - stored.checkedAt < CHECK_INTERVAL_MS) {
    const next: UpdateStatus =
      compareVersions(stored.version, currentVersion()) > 0
        ? { kind: 'available', version: stored.version, url: stored.url, notes: stored.notes }
        : { kind: 'current', version: currentVersion() };
    state = next;
    emit();
    return next;
  }

  state = { kind: 'checking' };
  emit();
  try {
    const response = await fetch(RELEASES_URL, {
      headers: { accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('http');
    const parsed = parseRelease((await response.json()) as Release);
    if (!parsed) throw new Error('payload');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // A failed cache only means another check next time.
    }
    const next: UpdateStatus =
      compareVersions(parsed.version, currentVersion()) > 0
        ? { kind: 'available', version: parsed.version, url: parsed.url, notes: parsed.notes }
        : { kind: 'current', version: currentVersion() };
    state = next;
    emit();
    return next;
  } catch {
    state = { kind: 'error' };
    emit();
    return state;
  }
}
