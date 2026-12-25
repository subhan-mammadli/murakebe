import { useSyncExternalStore } from 'react';

import { syncStatusBar } from '@/lib/native';
import { readStored } from '@/lib/storage';

/**
 * NISBET theme state: exactly two themes, Mürekkep (dark, default) and
 * Aharî (light). The canonical switch is `data-theme="murekkep|ahari"` on
 * <html>, which is what `styles/nisbet.css` keys on; there is no second
 * variable layer. Colours live only in CSS.
 *
 * Older installs stored `murakebe-theme` as a package id (`gece`, `saray`,
 * …) or the plain `dark`/`light` switch from before packages. Those migrate
 * by mode so a saved preference is never lost.
 */

export type ThemeId = 'murekkep' | 'ahari';
export type ThemeMode = 'dark' | 'light';

export interface ThemeState {
  id: ThemeId;
  mode: ThemeMode;
}

export const THEMES: Record<ThemeId, { mode: ThemeMode; canvas: string }> = {
  murekkep: { mode: 'dark', canvas: '#090E17' },
  ahari: { mode: 'light', canvas: '#EFEBDB' },
};

export const THEME_STORAGE_KEY = 'murakebe-theme';

/** Ids from the pre-NISBET theme packages, mapped to their replacement. */
const LEGACY_THEME_ID: Record<string, ThemeId> = {
  gece: 'murekkep',
  modern: 'murekkep',
  'saray-gecesi': 'murekkep',
  dark: 'murekkep',
  saray: 'ahari',
  cini: 'ahari',
  album: 'ahari',
  light: 'ahari',
};

/** Resolve any stored value to a NISBET theme id. */
export function resolveThemeId(stored: string | null | undefined): ThemeId {
  if (stored === 'murekkep' || stored === 'ahari') return stored;
  if (stored && stored in LEGACY_THEME_ID) return LEGACY_THEME_ID[stored] as ThemeId;
  return 'murekkep';
}

const listeners = new Set<() => void>();
let cache: ThemeState | null = null;

function readActive(): ThemeState {
  const stored = typeof localStorage === 'undefined' ? null : readStored(THEME_STORAGE_KEY);
  const id = resolveThemeId(stored);
  return { id, mode: THEMES[id].mode };
}

function snapshot(): ThemeState {
  if (!cache) cache = readActive();
  return cache;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persist(id: ThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // The theme still applies for this session.
  }
}

/** Apply the theme to the document; the single canonical attribute. */
export function applyTheme(id: ThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { mode, canvas } = THEMES[id];
  root.dataset.theme = id;
  root.dataset.themeMode = mode;
  root.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', canvas);
  syncStatusBar(mode);
}

export function setTheme(id: ThemeId): void {
  persist(id);
  applyTheme(id);
  cache = { id, mode: THEMES[id].mode };
  emit();
}

/** The header quick switch: Mürekkep <-> Aharî. */
export function toggleThemeMode(): void {
  setTheme(snapshot().id === 'ahari' ? 'murekkep' : 'ahari');
}

export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Apply the stored theme before React mounts (called from main). */
export function initTheme(): void {
  const { id } = snapshot();
  applyTheme(id);
  // Rewrite legacy ids (`gece`, `dark`, …) as the NISBET id.
  persist(id);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    cache = null;
    const { id } = snapshot();
    applyTheme(id);
    emit();
  });
}
