import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_CUSTOM_THEMES,
  parseThemePackage,
  THEME_COLOR_KEYS,
  type Theme,
  ThemeSchema,
} from './theme.js';

const colours = {
  bg: '#0e0f13',
  bgDeep: '#08090c',
  surface: '#171922',
  surface2: '#1d2029',
  elevated: '#22252f',
  fg: '#eef0f4',
  fgSoft: '#d6d9e0',
  muted: '#9aa1ad',
  faint: '#6d7480',
  primary: '#a78bfa',
  primaryBright: '#c4b0ff',
  secondary: '#5eead4',
  deep: '#312e81',
  danger: '#f87171',
};

const theme: Theme = {
  version: 1,
  id: 'modern',
  name: 'Modern',
  mode: 'dark',
  colors: colours,
  font: 'cormorant',
  pattern: 'girih',
  ornament: 'hairline',
};

test('accepts a complete theme package', () => {
  assert.deepEqual(parseThemePackage(theme), theme);
  assert.equal(THEME_COLOR_KEYS.length, 14);
  assert.equal(MAX_CUSTOM_THEMES, 24);
});

test('rejects unsafe or malformed values', () => {
  const bad = [
    { ...theme, id: 'Modern Theme' },
    { ...theme, id: 'x' },
    { ...theme, name: '' },
    { ...theme, mode: 'sepia' },
    { ...theme, font: 'comic' },
    { ...theme, pattern: 'url(https://evil)' },
    { ...theme, ornament: '<script>' },
    { ...theme, colors: { ...colours, bg: 'red' } },
    { ...theme, colors: { ...colours, bg: '#12345' } },
    { ...theme, colors: { ...colours, extra: '#ffffff' } },
    { ...theme, version: 2 },
    { ...theme, script: 'alert(1)' },
    null,
    'theme',
    [],
  ];
  for (const value of bad) {
    assert.equal(parseThemePackage(value), null, JSON.stringify(value).slice(0, 80));
  }
});

test('a colour cannot smuggle a CSS value', () => {
  const injected = {
    ...theme,
    colors: { ...colours, bg: '#000000; background-image: url(https://evil)' },
  };
  assert.equal(ThemeSchema.safeParse(injected).success, false);
});
