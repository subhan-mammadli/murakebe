import {
  compareSemver,
  LatestManifestSchema,
  type LocalizedNotes,
  UPDATE_MANIFEST_BASE_URL,
  UPDATE_PUBLIC_KEY_BASE64,
  type UpdateChannel,
  type UpdatePlatform,
} from '@murakebe/shared';
import { verifyAsync } from '@noble/ed25519';
import { useSyncExternalStore } from 'react';

/**
 * Signed update check.
 *
 * The app reads `updates/latest.json` (and its detached Ed25519 signature)
 * from the GitHub Pages site instead of querying the GitHub releases API. The
 * document carries the version, TR/EN notes, per-platform download URL, file
 * size and SHA-256. Nothing about the user is sent; the request is a plain
 * public file fetch. Android additionally verifies the downloaded APK's size
 * and SHA-256 before opening the system installer.
 */

export const RELEASES_PAGE = 'https://github.com/subhan-mammadli/murakebe/releases/latest';
export const UPDATE_CHANNEL_STORAGE_KEY = 'murakebe-update-channel';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const STORAGE_KEY_PREFIX = 'murakebe-update-check';
const PUBLIC_KEY = base64ToBytes(UPDATE_PUBLIC_KEY_BASE64);

export type UpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'current'; version: string }
  | {
      kind: 'available';
      version: string;
      url: string;
      notes: LocalizedNotes | null;
      sha256: string | null;
      size: number | null;
      channel: UpdateChannel;
      required: boolean;
    }
  | { kind: 'error' };

interface StoredCheck {
  checkedAt: number;
  channel: UpdateChannel;
  manifest: import('@murakebe/shared').LatestManifest;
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

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** `0.1.5` vs `v0.1.4` -> positive when the first is newer. */
export function compareVersions(left: string, right: string): number {
  return compareSemver(left, right);
}

function currentVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
}

export function manifestUrl(channel: UpdateChannel): string {
  return `${UPDATE_MANIFEST_BASE_URL}/${channel === 'beta' ? 'beta/' : ''}latest.json`;
}

function storageKey(channel: UpdateChannel): string {
  return `${STORAGE_KEY_PREFIX}:${channel}`;
}

export function getUpdateChannel(): UpdateChannel {
  try {
    return localStorage.getItem(UPDATE_CHANNEL_STORAGE_KEY) === 'beta' ? 'beta' : 'stable';
  } catch {
    return 'stable';
  }
}

export function setUpdateChannel(channel: UpdateChannel): void {
  try {
    localStorage.setItem(UPDATE_CHANNEL_STORAGE_KEY, channel);
  } catch {
    // The in-memory state still switches for this session.
  }
  state = { kind: 'idle' };
  emit();
}

/** Best-effort platform guess for the manifest's per-platform asset block. */
export function detectPlatform(userAgent?: string): UpdatePlatform {
  const agent = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/Android/i.test(agent)) return 'android';
  if (/Windows/i.test(agent)) return 'windows';
  return 'linux';
}

/** Verify a detached Ed25519 signature over the exact manifest bytes. */
export async function verifyManifestSignature(
  manifestText: string,
  signatureBase64: string,
  publicKey: Uint8Array = PUBLIC_KEY,
): Promise<boolean> {
  try {
    const signature = base64ToBytes(signatureBase64.replace(/\s+/g, ''));
    if (signature.length !== 64) return false;
    const message = new TextEncoder().encode(manifestText);
    return await verifyAsync(signature, message, publicKey);
  } catch {
    return false;
  }
}

/** Pure status derivation, exported for tests. */
export function updateStatusFor(
  manifest: import('@murakebe/shared').LatestManifest,
  current: string,
  platform: UpdatePlatform,
  channel: UpdateChannel,
): UpdateStatus {
  if (compareSemver(manifest.version, current) <= 0) {
    return { kind: 'current', version: current };
  }
  const asset = manifest.platforms[platform] ?? null;
  return {
    kind: 'available',
    version: manifest.version,
    url: asset?.url ?? RELEASES_PAGE,
    notes: manifest.notes,
    sha256: asset?.sha256 ?? null,
    size: asset?.size ?? null,
    channel,
    required: compareSemver(current, manifest.minSupportedVersion) < 0,
  };
}

function readCheck(channel: UpdateChannel): StoredCheck | null {
  try {
    const raw = localStorage.getItem(storageKey(channel));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      checkedAt?: unknown;
      channel?: unknown;
      manifest?: unknown;
    };
    if (typeof parsed.checkedAt !== 'number' || parsed.channel !== channel) return null;
    const manifest = LatestManifestSchema.safeParse(parsed.manifest);
    if (!manifest.success || manifest.data.channel !== channel) return null;
    return { checkedAt: parsed.checkedAt, channel, manifest: manifest.data };
  } catch {
    return null;
  }
}

async function fetchText(url: string, timeoutMs: number): Promise<string> {
  const response = await fetch(url, {
    headers: { accept: 'application/json, text/plain, */*' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`http ${response.status}`);
  const text = await response.text();
  if (text.length > 64 * 1024) throw new Error('payload too large');
  return text;
}

/** Fetch and verify the signed manifest; the result is kept for a day per channel. */
export async function checkForUpdate(force = false): Promise<UpdateStatus> {
  const channel = getUpdateChannel();
  if (!force) {
    const stored = readCheck(channel);
    if (stored && Date.now() - stored.checkedAt < CHECK_INTERVAL_MS) {
      state = updateStatusFor(stored.manifest, currentVersion(), detectPlatform(), channel);
      emit();
      return state;
    }
  }

  state = { kind: 'checking' };
  emit();
  try {
    const url = manifestUrl(channel);
    const [text, signature] = await Promise.all([
      fetchText(url, 10_000),
      fetchText(`${url}.sig`, 10_000),
    ]);
    if (!(await verifyManifestSignature(text, signature))) throw new Error('signature');
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error('payload');
    }
    const parsed = LatestManifestSchema.safeParse(raw);
    if (!parsed.success || parsed.data.channel !== channel) throw new Error('payload');

    const stored: StoredCheck = { checkedAt: Date.now(), channel, manifest: parsed.data };
    try {
      localStorage.setItem(storageKey(channel), JSON.stringify(stored));
    } catch {
      // A failed cache only means another check next time.
    }
    state = updateStatusFor(stored.manifest, currentVersion(), detectPlatform(), channel);
    emit();
    return state;
  } catch {
    state = { kind: 'error' };
    emit();
    return state;
  }
}
