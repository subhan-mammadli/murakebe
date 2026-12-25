import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isArabicText, normalizeWordText } from './words';

test('Arabic script detection covers the full Arabic blocks', () => {
  assert.equal(isArabicText('مُرَاقَبَة'), true);
  assert.equal(isArabicText('مـراقبة'), true); // tatweel
  assert.equal(isArabicText('مراقبة'), true);
  assert.equal(isArabicText('ﷲ'), true); // presentation form
  assert.equal(isArabicText('murakebe'), false);
  assert.equal(isArabicText('mürekkep 123'), false);
});

test('normalization folds Turkish case and Arabic variants', () => {
  assert.equal(normalizeWordText('  İSTANBUL  '), normalizeWordText('istanbul'));
  assert.equal(normalizeWordText('IŞIK'), normalizeWordText('ışık'));
  assert.equal(normalizeWordText('مُرَاقَبَة'), normalizeWordText('مراقبه'));
  assert.equal(normalizeWordText('أحمد'), normalizeWordText('احمد'));
  assert.equal(normalizeWordText('على'), normalizeWordText('علي'));
  assert.equal(normalizeWordText('مدرسة'), normalizeWordText('مدرسه'));
  assert.equal(normalizeWordText('merhaba   dünya'), normalizeWordText('MERHABA DÜNYA'));
});
