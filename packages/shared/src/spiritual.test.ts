import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { SpiritualCatalogSchema } from './spiritual.js';

const catalog = JSON.parse(
  readFileSync(new URL('../spiritual/catalog.json', import.meta.url), 'utf8'),
);

test('the shipped catalogue matches the schema', () => {
  const parsed = SpiritualCatalogSchema.safeParse(catalog);
  assert.equal(parsed.success, true, parsed.success ? '' : parsed.error.message);
});

test('ids are unique and hadiths carry a source', () => {
  const parsed = SpiritualCatalogSchema.parse(catalog);
  const ids = new Set<string>();
  for (const item of parsed.items) {
    assert.ok(!ids.has(item.id), `duplicate id ${item.id}`);
    ids.add(item.id);
    if (item.type === 'hadis') {
      assert.ok(item.source.label.tr && item.source.label.en, `${item.id} needs a source`);
    }
  }
});
