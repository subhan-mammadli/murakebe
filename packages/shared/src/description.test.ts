import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanDescription, decodeHtmlEntities } from './description.js';

test('turns br and block tags into line breaks', () => {
  assert.equal(
    cleanDescription('Birinci satır<br>İkinci<br/>Üçüncü<p>Paragraf</p>'),
    'Birinci satır\nİkinci\nÜçüncü\nParagraf',
  );
});

test('decodes named, decimal and hex entities once', () => {
  assert.equal(cleanDescription('A &amp; B &quot;test&quot; &#39;x&#39;'), 'A & B "test" \'x\'');
  assert.equal(cleanDescription('&#x1F600; &#128512;'), '😀 😀');
  assert.equal(cleanDescription('&amp;lt;b&amp;gt;'), '&lt;b&gt;');
  assert.equal(cleanDescription('Bilinmeyen &foo; kalır'), 'Bilinmeyen &foo; kalır');
  assert.equal(decodeHtmlEntities('&nbsp;x&nbsp;'), ' x ');
});

test('strips other tags but keeps their text', () => {
  assert.equal(
    cleanDescription('<b>Kalın</b> metin <a href="https://example.com">bağlantı</a>'),
    'Kalın metin bağlantı',
  );
});

test('collapses excessive blank lines and trims', () => {
  assert.equal(cleanDescription('\n\n  a  \n\n\n\nb\n\n'), 'a\n\nb');
});

test('handles empty and missing input', () => {
  assert.equal(cleanDescription(null), '');
  assert.equal(cleanDescription(undefined), '');
  assert.equal(cleanDescription('   '), '');
});
