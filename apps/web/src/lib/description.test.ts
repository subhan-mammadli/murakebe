import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tokenizeDescription } from './description';

test('plain descriptions stay one text token', () => {
  assert.deepEqual(tokenizeDescription('Merhaba dünya'), [
    { type: 'text', value: 'Merhaba dünya' },
  ]);
});

test('urls become links and sentence punctuation stays text', () => {
  const tokens = tokenizeDescription(
    'Kaynak: https://example.com/a?b=1, ayrıca (http://example.org/x).',
  );
  assert.deepEqual(tokens, [
    { type: 'text', value: 'Kaynak: ' },
    { type: 'url', value: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' },
    { type: 'text', value: ', ayrıca (' },
    { type: 'url', value: 'http://example.org/x', href: 'http://example.org/x' },
    { type: 'text', value: ').' },
  ]);
});

test('balanced parentheses inside a url are kept', () => {
  const tokens = tokenizeDescription('https://example.com/wiki/Foo_(bar)');
  assert.deepEqual(tokens, [
    {
      type: 'url',
      value: 'https://example.com/wiki/Foo_(bar)',
      href: 'https://example.com/wiki/Foo_(bar)',
    },
  ]);
});

test('only http(s) urls are recognised; html stays text', () => {
  const tokens = tokenizeDescription(
    '<script>alert(1)</script> javascript:alert(2) ftp://example.com/file',
  );
  assert.deepEqual(tokens, [
    {
      type: 'text',
      value: '<script>alert(1)</script> javascript:alert(2) ftp://example.com/file',
    },
  ]);
});

test('timestamps parse m:ss and h:mm:ss', () => {
  assert.deepEqual(tokenizeDescription('Bölüm 1:23:45 · kısa 2:05 sonra'), [
    { type: 'text', value: 'Bölüm ' },
    { type: 'timestamp', value: '1:23:45', seconds: 5025 },
    { type: 'text', value: ' · kısa ' },
    { type: 'timestamp', value: '2:05', seconds: 125 },
    { type: 'text', value: ' sonra' },
  ]);
});

test('timestamps inside urls are not split out', () => {
  const tokens = tokenizeDescription('https://youtu.be/abc?t=1:23');
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0]?.type, 'url');
});

test('invalid clock-like text stays text', () => {
  assert.deepEqual(tokenizeDescription('Sürüm 1:99 ve 12345:67'), [
    { type: 'text', value: 'Sürüm 1:99 ve 12345:67' },
  ]);
});
