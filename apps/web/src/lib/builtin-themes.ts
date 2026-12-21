import type { Theme } from '@murakebe/shared';

/**
 * Built-in theme packages, now in the NISBET language: two themes only,
 * `murekkep` (dark, default) and `ahari` (light). Older ids (`gece`, `album`,
 * `saray`, `cini`, `saray-gecesi`, `modern`, `dark`, `light`) migrate by mode
 * in `theme.ts`, so nothing a user saved is lost.
 */
export const BUILTIN_THEMES: Theme[] = [
  {
    version: 1,
    id: 'murekkep',
    name: 'Mürekkep',
    mode: 'dark',
    colors: {
      bg: '#090e17',
      bgDeep: '#060a11',
      surface: '#0f192b',
      surface2: '#15294a',
      elevated: '#101e36',
      fg: '#efebdb',
      fgSoft: '#d9d5c6',
      muted: '#a6b4c9',
      faint: '#8b9bb4',
      primary: '#14b8a6',
      primaryBright: '#2dd4bf',
      secondary: '#c5a862',
      deep: '#15294a',
      danger: '#c85a32',
    },
    font: 'nisbet',
    pattern: 'girih',
    ornament: 'hairline',
  },
  {
    version: 1,
    id: 'ahari',
    name: 'Aharî',
    mode: 'light',
    colors: {
      bg: '#efebdb',
      bgDeep: '#e3dec9',
      surface: '#f7f4e9',
      surface2: '#e3dec9',
      elevated: '#f7f4e9',
      fg: '#090e17',
      fgSoft: '#15294a',
      muted: '#3d4a5c',
      faint: '#4a5568',
      primary: '#086055',
      primaryBright: '#086055',
      secondary: '#6e5727',
      deep: '#15294a',
      danger: '#9e3f1c',
    },
    font: 'nisbet',
    pattern: 'girih',
    ornament: 'hairline',
  },
];

export const DEFAULT_THEME_ID = 'murekkep';
export const DARK_THEME_ID = 'murekkep';
export const LIGHT_THEME_ID = 'ahari';
