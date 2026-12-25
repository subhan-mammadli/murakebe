import {
  type SpiritualCatalog,
  SpiritualCatalogSchema,
  type SpiritualItem,
} from '@murakebe/shared';
import bundled from '@murakebe/shared/spiritual/catalog.json' with { type: 'json' };
import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';

/**
 * Repo-managed spiritual catalogue.
 *
 * The app ships a small sourced catalogue and refreshes it from GitHub after
 * 04:00 local once a day. Users never author content; a network failure keeps
 * the last good copy. Only the catalogue request leaves the device (GitHub sees
 * the IP), never which item was opened.
 */

export const CATALOG_URL = (
  (import.meta.env?.VITE_SPIRITUAL_CATALOG_URL as string | undefined) ??
  'https://raw.githubusercontent.com/subhan-mammadli/murakebe/main/packages/shared/spiritual/catalog.json'
).trim();

const STORAGE_KEY = 'murakebe-spiritual';
const REFRESH_HOUR = 4;
const FETCH_TIMEOUT_MS = 10_000;

interface Stored {
  version: 1;
  fetchedAt: number;
  etag: string | null;
  catalog: SpiritualCatalog;
}

const FALLBACK: Stored = {
  version: 1,
  fetchedAt: 0,
  etag: null,
  catalog: bundled as SpiritualCatalog,
};

let cache: Stored | null = null;
let inflight: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

function read(): Stored {
  if (typeof localStorage === 'undefined') return FALLBACK;
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return FALLBACK;
    const parsed: unknown = JSON.parse(raw);
    if (parsed == null || typeof parsed !== 'object') return FALLBACK;
    const value = parsed as Partial<Stored>;
    const catalog = SpiritualCatalogSchema.safeParse(value.catalog);
    if (!catalog.success) return FALLBACK;
    return {
      version: 1,
      fetchedAt: typeof value.fetchedAt === 'number' ? value.fetchedAt : 0,
      etag: typeof value.etag === 'string' ? value.etag : null,
      catalog: catalog.data,
    };
  } catch {
    return FALLBACK;
  }
}

function snapshot(): Stored {
  cache ??= read();
  return cache;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function persist(next: Stored): void {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The catalogue still works for this session.
  }
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSpiritualCatalog(): SpiritualCatalog {
  const stored = useSyncExternalStore(subscribe, snapshot, () => FALLBACK);
  return stored.catalog;
}

/** Latest local 04:00 boundary at or before `now`. */
export function lastRefreshBoundary(now: number): number {
  const date = new Date(now);
  if (date.getHours() < REFRESH_HOUR) date.setDate(date.getDate() - 1);
  date.setHours(REFRESH_HOUR, 0, 0, 0);
  return date.getTime();
}

export function needsRefresh(now: number, fetchedAt: number): boolean {
  if (fetchedAt === 0) return true;
  return fetchedAt < lastRefreshBoundary(now);
}

/**
 * One conditional request per day; failures keep the current catalogue and
 * report `false` so a manual refresh can tell the user.
 */
export async function refreshCatalog(force = false): Promise<boolean> {
  if (inflight) return inflight;
  const current = snapshot();
  const now = Date.now();
  if (!force && !needsRefresh(now, current.fetchedAt)) return true;

  inflight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(CATALOG_URL, {
        signal: controller.signal,
        cache: 'no-cache',
        headers: {
          accept: 'application/json',
          ...(current.etag ? { 'if-none-match': current.etag } : {}),
        },
      });
      if (response.status === 304) {
        persist({ ...current, fetchedAt: Date.now() });
        return true;
      }
      if (!response.ok) return false;
      const parsed = SpiritualCatalogSchema.safeParse(await response.json());
      if (!parsed.success) return false;
      persist({
        version: 1,
        fetchedAt: Date.now(),
        etag: response.headers.get('etag'),
        catalog: parsed.data,
      });
      return true;
    } catch {
      // Offline or invalid: keep the last good catalogue.
      return false;
    } finally {
      clearTimeout(timer);
      inflight = null;
    }
  })();

  return inflight;
}

export function itemsOfType(catalog: SpiritualCatalog, type: SpiritualItem['type']) {
  return catalog.items.filter((item) => item.type === type);
}
