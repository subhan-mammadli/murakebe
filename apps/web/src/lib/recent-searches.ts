import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';

/**
 * Recent searches, kept on this device only (localStorage). Newest first,
 * trimmed, de-duplicated case-insensitively, capped so the row stays short.
 */
const STORAGE_KEY = 'murakebe-recent-searches';
const MAX_RECENT = 8;
const MAX_QUERY = 200;

const EMPTY: string[] = [];
let cache: string[] | null = null;
const listeners = new Set<() => void>();

function isValid(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_QUERY;
}

function read(): string[] {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;
    const seen = new Set<string>();
    const result: string[] = [];
    for (const entry of parsed) {
      if (!isValid(entry)) continue;
      const trimmed = entry.trim();
      const key = trimmed.toLocaleLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
      if (result.length >= MAX_RECENT) break;
    }
    return result.length > 0 ? result : EMPTY;
  } catch {
    return EMPTY;
  }
}

function snapshot(): string[] {
  if (cache === null) cache = read();
  return cache;
}

function emit() {
  for (const listener of listeners) listener();
}

function write(next: string[]) {
  cache = next;
  try {
    if (next.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or disabled; the in-memory list still works.
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRecentSearches(): string[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

export function addRecentSearch(query: string) {
  const trimmed = query.trim().slice(0, MAX_QUERY);
  if (!trimmed) return;
  const current = snapshot();
  const key = trimmed.toLocaleLowerCase();
  const next = [trimmed, ...current.filter((entry) => entry.toLocaleLowerCase() !== key)].slice(
    0,
    MAX_RECENT,
  );
  if (next.length === current.length && next.every((entry, index) => entry === current[index])) {
    return;
  }
  write(next);
}

export function clearRecentSearches() {
  if (snapshot().length === 0) return;
  write([]);
}
