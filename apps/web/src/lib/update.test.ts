import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compareVersions } from './update';

test('compares dotted versions with an optional v prefix', () => {
  assert.equal(compareVersions('0.1.5', '0.1.4'), 1);
  assert.equal(compareVersions('v0.1.5', '0.1.5'), 0);
  assert.equal(compareVersions('0.1.4', '0.1.5'), -1);
  assert.equal(compareVersions('0.2.0', '0.10.0'), -1);
  assert.equal(compareVersions('1.0.0', '0.99.99'), 1);
  assert.equal(compareVersions('0.1', '0.1.0'), 0);
  assert.equal(compareVersions('v1.2.3-beta', '1.2.3'), 0);
});
