import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ThemeSchema } from '@murakebe/shared';

import { BUILTIN_THEMES } from './builtin-themes';

test('every built-in theme package is valid', () => {
  for (const theme of BUILTIN_THEMES) {
    const parsed = ThemeSchema.safeParse(theme);
    assert.equal(
      parsed.success,
      true,
      `${theme.id}: ${parsed.success ? '' : parsed.error.message}`,
    );
  }
});

test('built-in ids are unique and cover both modes', () => {
  const ids = new Set<string>();
  for (const theme of BUILTIN_THEMES) {
    assert.ok(!ids.has(theme.id), `duplicate ${theme.id}`);
    ids.add(theme.id);
  }
  const modes = new Set(BUILTIN_THEMES.map((theme) => theme.mode));
  assert.deepEqual([...modes].sort(), ['dark', 'light']);
});

test('every theme declares a full colour set', () => {
  for (const theme of BUILTIN_THEMES) {
    for (const [key, value] of Object.entries(theme.colors)) {
      assert.match(value, /^#[0-9a-fA-F]{6}$/, `${theme.id}.${key}`);
    }
  }
});
