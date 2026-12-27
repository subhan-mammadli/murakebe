import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_LANGUAGE, normalizeLanguage } from './registry';

test('fresh installs default to Turkish', () => {
  assert.equal(DEFAULT_LANGUAGE, 'tr');
  assert.equal(normalizeLanguage('tr-TR'), 'tr');
  assert.equal(normalizeLanguage('en-US'), 'en');
  assert.equal(normalizeLanguage('az-AZ'), null);
});
