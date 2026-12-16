import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  checkBlockRule,
  classifyChannel,
  decodeBlockedChannelsHeader,
  decodeBlockRulesHeader,
  encodeBlockedChannelsHeader,
  encodeBlockRulesHeader,
  isBlockedByRules,
  isDescriptionBlocked,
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

test('classifies a channel by identity, sample and description', () => {
  const rules = parseBlockRules(['minecraft']);
  const clean = (count: number, total: number) => ({
    name: 'Kanal',
    handle: '@kanal',
    items: [
      ...Array.from({ length: count }, () => 'Minecraft video'),
      ...Array.from({ length: total - count }, () => 'temiz video'),
    ],
  });

  assert.equal(
    classifyChannel({ name: 'Minecraft Dünyası', items: [] }, rules).blocked,
    true,
    'name match',
  );
  assert.equal(
    classifyChannel({ name: 'Kanal', handle: '@MinecraftTR', items: [] }, rules).blocked,
    true,
    'handle match',
  );

  // Three matches with a 30% ratio bite.
  assert.equal(classifyChannel(clean(3, 10), rules).blocked, true);
  // Two matches are not enough for a large sample, even above the ratio.
  assert.equal(classifyChannel(clean(2, 5), rules).blocked, false);
  // A small sample with every item matching blocks.
  assert.equal(classifyChannel(clean(2, 2), rules).blocked, true);
  // A single item is never a channel verdict by itself.
  assert.equal(classifyChannel(clean(1, 1), rules).blocked, false);

  // Description match alone is scrubbed, not blocked.
  const descOnly = { name: 'Kanal', description: 'Minecraft', items: ['temiz'] };
  const descVerdict = classifyChannel(descOnly, rules);
  assert.equal(descVerdict.blocked, false);
  assert.equal(descVerdict.descriptionMatched, true);
  assert.equal(isDescriptionBlocked('Minecraft', rules), true);

  // Description + two matches / 20% blocks.
  assert.equal(classifyChannel({ ...descOnly, items: clean(2, 10).items }, rules).blocked, true);
  assert.equal(classifyChannel({ ...descOnly, items: clean(1, 2).items }, rules).blocked, false);
  assert.equal(classifyChannel({ ...descOnly, items: clean(2, 11).items }, rules).blocked, false);
  // An explicit description field on a clean profile does not block randomly.
  assert.equal(classifyChannel({ ...clean(0, 5), description: 'Minecraft' }, rules).blocked, false);
  // No rules never blocks.
  assert.equal(classifyChannel({ name: 'Minecraft', items: ['Minecraft'] }, []).blocked, false);
});

test('round-trips manually blocked channels and drops invalid ids', () => {
  const first = 'UCs2KeKTkPADsRCg_O0RIo_A';
  const channels = [first, 'UClSRQHOTv8551MUhNrtah2A'];
  assert.deepEqual(decodeBlockedChannelsHeader(encodeBlockedChannelsHeader(channels)), channels);
  assert.deepEqual(
    decodeBlockedChannelsHeader(encodeBlockedChannelsHeader(['short', 'bad id!', first])),
    [first],
  );
  assert.equal(decodeBlockedChannelsHeader(undefined), null);
  assert.equal(decodeBlockedChannelsHeader(''), null);
  assert.equal(decodeBlockedChannelsHeader('!!!'), null);
  assert.deepEqual(decodeBlockedChannelsHeader(encodeBlockedChannelsHeader([])), []);
});

test('caps the number of manually blocked channels', () => {
  const many = Array.from({ length: 250 }, (_, index) => `UC${String(index).padStart(22, '0')}`);
  const decoded = decodeBlockedChannelsHeader(encodeBlockedChannelsHeader(many));
  assert.ok(decoded);
  if (!decoded) throw new Error('decoded');
  assert.equal(decoded.length, 200);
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
