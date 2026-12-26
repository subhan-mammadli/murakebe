import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';

/**
 * Local preferences. Deliberately small: product rules (ask before every
 * video, no autoplay, no feed) are not settings.
 */
export const QUALITY_OPTIONS = ['auto', 1080, 720, 480, 360] as const;

export type DefaultQuality = (typeof QUALITY_OPTIONS)[number];

export interface Settings {
  version: 1;
  defaultQuality: DefaultQuality;
  /** Keep playing (and enter PiP) when leaving the app; phones default on. */
  backgroundPlay: boolean;
  /**
   * Optional audio-only background mode: no PiP, screen may sleep, media
   * session / lock-screen / headset controls stay available.
   */
  musicMode: boolean;
}

const STORAGE_KEY = 'murakebe-settings';
const DEFAULT_BACKGROUND_PLAY =
  typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const DEFAULTS: Settings = {
  version: 1,
  defaultQuality: 'auto',
  backgroundPlay: DEFAULT_BACKGROUND_PLAY,
  musicMode: false,
};

let cache: Settings | null = null;
const listeners = new Set<() => void>();

function isQuality(value: unknown): value is DefaultQuality {
  if (value === 'auto') return true;
  return typeof value === 'number' && (QUALITY_OPTIONS as readonly number[]).includes(value);
}

function read(): Settings {
  if (typeof localStorage === 'undefined') return DEFAULTS;
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed: unknown = JSON.parse(raw);
    if (parsed == null || typeof parsed !== 'object') return DEFAULTS;
    const defaultQuality = (parsed as { defaultQuality?: unknown }).defaultQuality;
    const backgroundPlay = (parsed as { backgroundPlay?: unknown }).backgroundPlay;
    const musicMode = (parsed as { musicMode?: unknown }).musicMode;
    if (!isQuality(defaultQuality)) return DEFAULTS;
    return {
      version: 1,
      defaultQuality,
      backgroundPlay:
        typeof backgroundPlay === 'boolean' ? backgroundPlay : DEFAULT_BACKGROUND_PLAY,
      musicMode: typeof musicMode === 'boolean' ? musicMode : false,
    };
  } catch {
    return DEFAULTS;
  }
}

function snapshot(): Settings {
  cache ??= read();
  return cache;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateSettings(patch: Partial<Omit<Settings, 'version'>>): void {
  const next: Settings = { ...snapshot(), ...patch, version: 1 };
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Preferences still apply for this session.
  }
  emit();
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULTS);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    cache = read();
    emit();
  });
}
