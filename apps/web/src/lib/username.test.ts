import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizeUsername, USERNAME_MAX_LENGTH } from './username';

test('empty and blank names stay empty', () => {
  assert.equal(normalizeUsername(''), '');
  assert.equal(normalizeUsername('   \t\n  '), '');
});

test('surrounding and repeated whitespace collapses', () => {
  assert.equal(normalizeUsername('  Deniz   Yıldız  '), 'Deniz Yıldız');
});

test('control characters cannot be stored or sent', () => {
  assert.equal(normalizeUsername('den\u0000iz\u007f'), 'den iz');
});

test('names are capped by code point, not broken surrogate pairs', () => {
  const long = 'a'.repeat(USERNAME_MAX_LENGTH + 10);
  assert.equal(normalizeUsername(long), 'a'.repeat(USERNAME_MAX_LENGTH));
  const emoji = '😀'.repeat(USERNAME_MAX_LENGTH + 2);
  assert.equal(normalizeUsername(emoji), '😀'.repeat(USERNAME_MAX_LENGTH));
  assert.equal(Array.from(normalizeUsername(emoji)).length, USERNAME_MAX_LENGTH);
});
