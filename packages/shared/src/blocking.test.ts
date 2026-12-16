import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  checkBlockRule,
  decodeBlockRulesHeader,
  encodeBlockRulesHeader,
  isBlockedByRules,
  matchesBlockRule,
  normalizeFilterText,
  parseBlockRule,
  parseBlockRules,
} from './blocking.js';

interface ProtectedList {
  version: number;
  terms: string[];
}

const protectedList = JSON.parse(
  readFileSync(new URL('../blocking/protected.json', import.meta.url), 'utf8'),
) as ProtectedList;

test('normalises Turkish spellings and punctuation', () => {
  assert.equal(normalizeFilterText('İSLÂM'), 'islam');
  assert.equal(normalizeFilterText('ISLAM'), 'islam');
  assert.equal(normalizeFilterText('ılık'), 'ilik');
  assert.equal(normalizeFilterText("Kur'ân"), 'kuran');
  assert.equal(normalizeFilterText('EHL-İ SÜNNET'), 'ehl i sunnet');
  assert.equal(normalizeFilterText('  Çok   Güzel  '), 'cok guzel');
  assert.equal(normalizeFilterText('!!!'), '');
});

test('parses words, quoted phrases and exceptions', () => {
  const rule = parseBlockRule('"sabah namazı" -hacı');
  assert.ok(rule);
  if (!rule) throw new Error('rule');
  assert.deepEqual(rule.terms, ['sabah namazi']);
  assert.deepEqual(rule.exceptions, ['haci']);

  assert.equal(parseBlockRule('a'), null);
  assert.equal(parseBlockRule('-word'), null);
  assert.equal(parseBlockRule('   '), null);

  const deduped = parseBlockRule('namaz NAMAZ');
  assert.ok(deduped);
  if (!deduped) throw new Error('rule');
  assert.deepEqual(deduped.terms, ['namaz']);

  const quotedDash = parseBlockRule('"-word"');
  assert.ok(quotedDash);
  if (!quotedDash) throw new Error('rule');
  assert.deepEqual(quotedDash.exceptions, []);
  assert.deepEqual(quotedDash.terms, ['word']);
});

test('refuses to save protected terms in any spelling', () => {
  for (const term of protectedList.terms) {
    const check = checkBlockRule(term, protectedList.terms);
    assert.equal(check.ok, false, `protected term was accepted: ${term}`);
  }

  assert.equal(checkBlockRule('sabah namazı', protectedList.terms).ok, false);
  assert.equal(checkBlockRule('NAMAZ', protectedList.terms).ok, false);
  assert.equal(checkBlockRule('"ramazan programı"', protectedList.terms).ok, false);
  assert.equal(checkBlockRule('ehlisünnet', protectedList.terms).ok, false);
});

test('allows person names and everyday words', () => {
  assert.equal(checkBlockRule('Mevlânâ', protectedList.terms).ok, true);
  assert.equal(checkBlockRule('Yunus Emre', protectedList.terms).ok, true);
  assert.equal(checkBlockRule('çizgi film', protectedList.terms).ok, true);
});

test('an allowed name that contains a protected fragment is still refused', () => {
  // Documented consequence of the "contains" rule: `hac` sits inside `hacı`.
  const check = checkBlockRule('Hacı Bektaş', protectedList.terms);
  assert.equal(check.ok, false);
  assert.equal(check.ok ? null : check.protectedTerm, 'hac');
});

test('matches text and lets an exception cancel a term', () => {
  const rule = parseBlockRule('kötü -kötülük');
  assert.ok(rule);
  if (!rule) throw new Error('rule');
  assert.equal(matchesBlockRule('kötü video', rule), true);
  assert.equal(matchesBlockRule('kötülük üzerine', rule), false);

  const plain = parseBlockRule('kötü');
  assert.ok(plain);
  if (!plain) throw new Error('rule');
  assert.equal(matchesBlockRule('çok kötü bir video', plain), true);
  assert.equal(matchesBlockRule('güzel bir video', plain), false);
});

test('filters a result by any of its fields', () => {
  const rules = parseBlockRules(['kötü']);
  assert.equal(isBlockedByRules(['başlık', 'kanal', 'açıklama'], rules), false);
  assert.equal(isBlockedByRules(['başlık', null, 'çok kötü'], rules), true);
  assert.equal(isBlockedByRules([], rules), false);
  assert.equal(isBlockedByRules(['kötü'], []), false);
});

test('round-trips rules through the header encoding', () => {
  const rules = ['namaz', '"kötü film"', 'ehl-i sünnet', 'Osmanlı'];
  const decoded = decodeBlockRulesHeader(encodeBlockRulesHeader(rules));
  assert.deepEqual(decoded, rules);
});

test('rejects an unreadable header', () => {
  assert.equal(decodeBlockRulesHeader(undefined), null);
  assert.equal(decodeBlockRulesHeader(''), null);
  assert.equal(decodeBlockRulesHeader('!!!not-base64!!!'), null);
  assert.deepEqual(decodeBlockRulesHeader(encodeBlockRulesHeader([])), []);
});

test('caps the number of rules and their length', () => {
  const many = Array.from({ length: 250 }, (_, index) => `kelime${index}`);
  const decoded = decodeBlockRulesHeader(encodeBlockRulesHeader(many));
  assert.ok(decoded);
  if (!decoded) throw new Error('decoded');
  assert.equal(decoded.length, 200);

  const long = 'a'.repeat(500);
  const capped = decodeBlockRulesHeader(encodeBlockRulesHeader([long]));
  assert.ok(capped);
  if (!capped) throw new Error('capped');
  assert.equal(capped[0]?.length, 200);
});

test('the protected list stays open and free of person names', () => {
  assert.equal(protectedList.version, 1);
  assert.ok(protectedList.terms.length >= 30);
  for (const term of ["Kur'an", 'namaz', 'Osmanlı', 'zikir']) {
    assert.ok(protectedList.terms.includes(term), `missing term: ${term}`);
  }
  for (const name of ['Mevlânâ', 'Yunus Emre', 'Hacı Bektaş']) {
    assert.equal(protectedList.terms.includes(name), false, `person name in list: ${name}`);
  }
});
