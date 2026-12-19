import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lastRefreshBoundary, needsRefresh } from './spiritual';

const at = (value: string) => new Date(value).getTime();

test('a fresh install always refreshes', () => {
  assert.equal(needsRefresh(at('2026-12-19T12:00:00'), 0), true);
});

test('the 04:00 boundary rolls over a day', () => {
  const fetched = at('2026-12-19T05:00:00');
  assert.equal(needsRefresh(at('2026-12-19T23:00:00'), fetched), false);
  assert.equal(needsRefresh(at('2026-12-20T03:59:00'), fetched), false);
  assert.equal(needsRefresh(at('2026-12-20T04:00:00'), fetched), true);
});

test('a fetch before 04:00 belongs to the previous day', () => {
  const fetched = at('2026-12-19T02:00:00');
  assert.equal(lastRefreshBoundary(at('2026-12-19T03:00:00')), at('2026-12-18T04:00:00'));
  assert.equal(needsRefresh(at('2026-12-19T03:00:00'), fetched), false);
  assert.equal(needsRefresh(at('2026-12-19T05:00:00'), fetched), true);
});
