import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveThemeId, THEMES } from './theme';

test('the two NISBET themes cover both modes', () => {
  assert.deepEqual(Object.keys(THEMES).sort(), ['ahari', 'murekkep']);
  assert.equal(THEMES.murekkep.mode, 'dark');
  assert.equal(THEMES.ahari.mode, 'light');
});

test('stored NISBET ids resolve to themselves', () => {
  assert.equal(resolveThemeId('murekkep'), 'murekkep');
  assert.equal(resolveThemeId('ahari'), 'ahari');
});

test('pre-NISBET package ids migrate by mode', () => {
  for (const id of ['gece', 'modern', 'saray-gecesi', 'dark']) {
    assert.equal(resolveThemeId(id), 'murekkep', id);
  }
  for (const id of ['saray', 'cini', 'album', 'light']) {
    assert.equal(resolveThemeId(id), 'ahari', id);
  }
});

test('unknown or missing values fall back to Mürekkep', () => {
  assert.equal(resolveThemeId(null), 'murekkep');
  assert.equal(resolveThemeId(undefined), 'murekkep');
  assert.equal(resolveThemeId(''), 'murekkep');
  assert.equal(resolveThemeId('sepia'), 'murekkep');
});
