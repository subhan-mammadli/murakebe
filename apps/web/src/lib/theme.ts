import { MAX_CUSTOM_THEMES, type Theme, ThemeSchema } from '@murakebe/shared';
import { useSyncExternalStore } from 'react';
import {
  BUILTIN_THEMES,
  DARK_THEME_ID,
  DEFAULT_THEME_ID,
  LIGHT_THEME_ID,
} from '@/lib/builtin-themes';
import { syncStatusBar } from '@/lib/native';
import { readStored } from '@/lib/storage';

/**
 * Theme packages.
 *
 * Built-ins ship with the app; users can duplicate one, edit it or import a
 * JSON package. Packages are data only (colours, a bundled font, a pattern and
 * an ornament style), validated by `ThemeSchema` and applied as CSS custom
 * properties, so an imported theme cannot run code. Everything stays on this
 * device and is never sent to the server.
 */

export const THEME_STORAGE_KEY = 'murakebe-theme';
export const THEME_MODE_STORAGE_KEY = 'murakebe-theme-mode';
export const THEME_BG_STORAGE_KEY = 'murakebe-theme-bg';
export const CUSTOM_THEMES_STORAGE_KEY = 'murakebe-themes';

export interface ThemeState {
  theme: Theme;
  mode: 'light' | 'dark';
  custom: Theme[];
}

const listeners = new Set<() => void>();
let cache: ThemeState | null = null;

function builtin(id: string | null | undefined): Theme | null {
  if (!id) return null;
  return BUILTIN_THEMES.find((theme) => theme.id === id) ?? null;
}

/**
 * Theme ids that existed before NISBET. Their mode decides the replacement:
 * dark themes become Mürekkep, light themes Aharî.
 */
const LEGACY_MODE: Record<string, 'light' | 'dark'> = {
  gece: 'dark',
  modern: 'dark',
  'saray-gecesi': 'dark',
  dark: 'dark',
  saray: 'light',
  cini: 'light',
  album: 'light',
  light: 'light',
};

function migrateId(id: string | null | undefined): string | null {
  if (!id) return null;
  if (builtin(id)) return id;
  const mode = LEGACY_MODE[id];
  if (!mode) return id;
  return mode === 'light' ? LIGHT_THEME_ID : DARK_THEME_ID;
}

/** Old packages carried a font, pattern and ornament vocabulary that no longer exists. */
function migratePackage(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const item = { ...(value as Record<string, unknown>) };
  item.font = 'nisbet';
  item.pattern = item.pattern === 'none' ? 'none' : 'girih';
  item.ornament = item.ornament === 'none' ? 'none' : 'hairline';
  return item;
}

function readCustom(): Theme[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = readStored(CUSTOM_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set(BUILTIN_THEMES.map((theme) => theme.id));
    const themes: Theme[] = [];
    for (const item of parsed) {
      const theme = ThemeSchema.safeParse(migratePackage(item));
      if (!theme.success || seen.has(theme.data.id)) continue;
      seen.add(theme.data.id);
      themes.push(theme.data);
      if (themes.length >= MAX_CUSTOM_THEMES) break;
    }
    return themes;
  } catch {
    return [];
  }
}

function readActive(): Theme {
  if (typeof localStorage === 'undefined') return builtin(DEFAULT_THEME_ID) as Theme;
  const stored = migrateId(readStored(THEME_STORAGE_KEY));
  const custom = readCustom();
  return (
    builtin(stored) ??
    custom.find((theme) => theme.id === stored) ??
    builtin(DEFAULT_THEME_ID) ??
    (BUILTIN_THEMES[0] as Theme)
  );
}

function snapshot(): ThemeState {
  if (!cache) {
    const theme = readActive();
    cache = { theme, mode: theme.mode, custom: readCustom() };
  }
  return cache;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persistCustom(custom: Theme[]): void {
  try {
    localStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(custom));
  } catch {
    // The theme still applies for this session.
  }
}

function persistActive(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.id);
    localStorage.setItem(THEME_MODE_STORAGE_KEY, theme.mode);
    localStorage.setItem(THEME_BG_STORAGE_KEY, theme.colors.bg);
    localStorage.setItem(`murakebe-theme-last-${theme.mode}`, theme.id);
  } catch {
    // The theme still applies for this session.
  }
}

const COLOR_VARIABLES: Record<keyof Theme['colors'], string> = {
  bg: '--bg',
  bgDeep: '--bg-deep',
  surface: '--surface',
  surface2: '--surface-2',
  elevated: '--elevated',
  fg: '--fg',
  fgSoft: '--fg-soft',
  muted: '--muted',
  faint: '--faint',
  primary: '--gold',
  primaryBright: '--gold-bright',
  secondary: '--turquoise',
  deep: '--lapis',
  danger: '--danger',
};

/** Apply a package to the document; only whitelisted tokens are written. */
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  // NISBET's runtime keys on the theme name; the app also keeps the plain
  // light/dark mode for the Android status bar.
  root.dataset.theme = theme.mode === 'light' ? 'ahari' : 'murekkep';
  root.dataset.themeMode = theme.mode;
  root.dataset.themeId = theme.id;
  root.dataset.themeFont = theme.font;
  root.dataset.themePattern = theme.pattern;
  root.dataset.themeOrnament = theme.ornament;
  for (const [key, variable] of Object.entries(COLOR_VARIABLES)) {
    root.style.setProperty(variable, theme.colors[key as keyof Theme['colors']]);
  }
  // Gold tints derived from the package's primary colour.
  root.style.setProperty('--gold-soft', `${theme.colors.primary}38`);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.colors.bg);
  root.style.setProperty('--mark-gold', theme.colors.primary);
  root.style.setProperty('--mark-play', theme.colors.secondary);
  root.style.setProperty('--mark-navy', theme.colors.deep);
  root.style.setProperty('--mark-petal', theme.colors.elevated);
  syncStatusBar(theme.mode);
}

export function setTheme(id: string): void {
  const state = snapshot();
  const theme = builtin(id) ?? state.custom.find((item) => item.id === id);
  if (!theme) return;
  persistActive(theme);
  applyTheme(theme);
  cache = { ...state, theme, mode: theme.mode };
  emit();
}

/** Quick switch used by the header button: last light / dark theme. */
export function toggleThemeMode(): void {
  const state = snapshot();
  const nextMode = state.mode === 'dark' ? 'light' : 'dark';
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem(`murakebe-theme-last-${nextMode}`);
  } catch {
    // Fall back to the defaults below.
  }
  const preferred = nextMode === 'light' ? LIGHT_THEME_ID : DARK_THEME_ID;
  const theme =
    builtin(migrateId(remembered)) ??
    state.custom.find((item) => item.id === remembered && item.mode === nextMode) ??
    builtin(preferred) ??
    BUILTIN_THEMES.find((item) => item.mode === nextMode);
  if (theme) setTheme(theme.id);
}

export function saveCustomTheme(theme: Theme): { ok: boolean; error?: string } {
  const parsed = ThemeSchema.safeParse(theme);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  if (builtin(parsed.data.id)) return { ok: false, error: 'reserved' };
  const state = snapshot();
  const existing = state.custom.findIndex((item) => item.id === parsed.data.id);
  let custom: Theme[];
  if (existing >= 0) {
    custom = state.custom.map((item, index) => (index === existing ? parsed.data : item));
  } else {
    if (state.custom.length >= MAX_CUSTOM_THEMES) return { ok: false, error: 'full' };
    custom = [...state.custom, parsed.data];
  }
  persistCustom(custom);
  cache = { ...state, custom };
  if (state.theme.id === parsed.data.id) setTheme(parsed.data.id);
  else emit();
  return { ok: true };
}

export function deleteCustomTheme(id: string): void {
  const state = snapshot();
  if (!state.custom.some((theme) => theme.id === id)) return;
  const custom = state.custom.filter((theme) => theme.id !== id);
  persistCustom(custom);
  cache = { ...state, custom };
  if (state.theme.id === id) setTheme(DEFAULT_THEME_ID);
  else emit();
}

export function parseImportedTheme(text: string): { theme?: Theme; error?: string } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: 'json' };
  }
  const parsed = ThemeSchema.safeParse(value);
  if (!parsed.success) return { error: 'invalid' };
  if (builtin(parsed.data.id)) return { error: 'reserved' };
  return { theme: parsed.data };
}

export function exportTheme(theme: Theme): string {
  return JSON.stringify(theme, null, 2);
}

export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function allThemes(custom: readonly Theme[]): Array<{ theme: Theme; builtin: boolean }> {
  return [
    ...BUILTIN_THEMES.map((theme) => ({ theme, builtin: true })),
    ...custom.map((theme) => ({ theme, builtin: false })),
  ];
}

/** Apply the stored theme before React mounts (called from main). */
export function initTheme(): void {
  const theme = snapshot().theme;
  applyTheme(theme);
  // Rewrites old `light`/`dark` values as a real package id.
  persistActive(theme);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== CUSTOM_THEMES_STORAGE_KEY) return;
    cache = null;
    applyTheme(snapshot().theme);
    emit();
  });
}
