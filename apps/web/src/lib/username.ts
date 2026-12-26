import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';

/**
 * The optional display name chosen once, on the first launch. It is stored
 * only on this device ("asked" is remembered even when it is left empty, so
 * the prompt never returns). Telemetry only includes it while the counter is
 * enabled and the name is not empty.
 */
export const USERNAME_STORAGE_KEY = 'murakebe-username';
export const USERNAME_MAX_LENGTH = 32;

export interface UsernameState {
  version: 1;
  asked: boolean;
  name: string;
}

const EMPTY: UsernameState = { version: 1, asked: false, name: '' };

function stripControls(value: string): string {
  let out = '';
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    out += code < 0x20 || (code >= 0x7f && code <= 0x9f) ? ' ' : char;
  }
  return out;
}

/** Same normalisation on both sides of the wire: trim, collapse whitespace, cap code points. */
export function normalizeUsername(raw: string): string {
  const cleaned = stripControls(raw).replace(/\s+/g, ' ').trim();
  const codePoints = Array.from(cleaned);
  if (codePoints.length <= USERNAME_MAX_LENGTH) return cleaned;
  return codePoints.slice(0, USERNAME_MAX_LENGTH).join('').trim();
}

function read(): UsernameState {
  const raw = readStored(USERNAME_STORAGE_KEY);
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed == null || typeof parsed !== 'object') return EMPTY;
    const state = parsed as Partial<UsernameState>;
    return {
      version: 1,
      asked: state.asked === true,
      name: typeof state.name === 'string' ? normalizeUsername(state.name) : '',
    };
  } catch {
    return EMPTY;
  }
}

let cache: UsernameState | null = null;
const listeners = new Set<() => void>();

function snapshot(): UsernameState {
  cache ??= read();
  return cache;
}

function persist(next: UsernameState): void {
  cache = next;
  try {
    localStorage.setItem(USERNAME_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable; the choice still applies for this session.
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usernameSnapshot(): UsernameState {
  return snapshot();
}

/** Saves the answer (possibly empty) and marks the prompt as done forever. */
export function saveUsername(raw: string): void {
  persist({ version: 1, asked: true, name: normalizeUsername(raw) });
  emit();
}

/** Dismisses the prompt without a name; it never shows again. */
export function skipUsername(): void {
  persist({ version: 1, asked: true, name: '' });
  emit();
}

/** Clears the saved name without asking again (used by the counter id reset). */
export function clearUsernameName(): void {
  const current = snapshot();
  persist({ version: 1, asked: current.asked, name: '' });
  emit();
}

export function isUsernameAsked(): boolean {
  return snapshot().asked;
}

export function useUsername(): UsernameState {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== USERNAME_STORAGE_KEY) return;
    cache = read();
    emit();
  });
}
