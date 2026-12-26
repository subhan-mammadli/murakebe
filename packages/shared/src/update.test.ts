import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BundleManifestSchema,
  compareSemver,
  isAllowedBundleUrl,
  LatestManifestSchema,
  UPDATE_PUBLIC_KEY_BASE64,
} from './update.js';

const SHA = 'a'.repeat(64);

test('embedded update public key is a raw 32-byte Ed25519 key', () => {
  assert.equal(Buffer.from(UPDATE_PUBLIC_KEY_BASE64, 'base64').length, 32);
});

test('validates a stable latest manifest', () => {
  const parsed = LatestManifestSchema.parse({
    schema: 1,
    version: '0.1.7',
    channel: 'stable',
    minSupportedVersion: '0.1.6',
    publishedAt: '2026-12-26T12:00:00Z',
    notes: { tr: 'Türkçe notlar', en: 'English notes' },
    platforms: {
      android: {
        url: 'https://github.com/subhan-mammadli/murakebe/releases/latest/download/murakebe.apk',
        size: 66300000,
        sha256: SHA,
      },
    },
  });
  assert.equal(parsed.version, '0.1.7');
  assert.equal(parsed.platforms.android?.size, 66300000);
  assert.equal(parsed.platforms.windows, undefined);
});

test('rejects non-https update assets and bad hashes', () => {
  const base = {
    schema: 1,
    version: '0.1.7',
    channel: 'stable',
    minSupportedVersion: '0.1.6',
    publishedAt: '2026-12-26T12:00:00Z',
    notes: { tr: '', en: '' },
  };
  assert.equal(
    LatestManifestSchema.safeParse({
      ...base,
      platforms: { android: { url: 'http://example.com/a.apk', size: 1, sha256: SHA } },
    }).success,
    false,
  );
  assert.equal(
    LatestManifestSchema.safeParse({
      ...base,
      platforms: { android: { url: 'https://example.com/a.apk', size: 1, sha256: 'short' } },
    }).success,
    false,
  );
  assert.equal(
    LatestManifestSchema.safeParse({ ...base, version: 'latest', platforms: {} }).success,
    false,
  );
});

test('validates a live web bundle manifest', () => {
  const parsed = BundleManifestSchema.parse({
    schema: 1,
    channel: 'beta',
    version: '0.1.7',
    bundleVersion: 4,
    minAppVersion: '0.1.6',
    publishedAt: '2026-12-26T12:00:00Z',
    url: 'bundle.zip',
    size: 2345678,
    sha256: SHA,
  });
  assert.equal(parsed.bundleVersion, 4);
  assert.equal(parsed.url, 'bundle.zip');
});

test('bundle urls are relative or https only', () => {
  assert.equal(isAllowedBundleUrl('bundle.zip'), true);
  assert.equal(isAllowedBundleUrl('https://example.com/bundle.zip'), true);
  assert.equal(isAllowedBundleUrl('http://example.com/bundle.zip'), false);
  assert.equal(isAllowedBundleUrl('//evil.example/bundle.zip'), false);
  assert.equal(isAllowedBundleUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedBundleUrl('../bundle.zip'), false);
  assert.equal(isAllowedBundleUrl('dir/../../bundle.zip'), false);
});

test('compares dotted versions', () => {
  assert.equal(compareSemver('0.1.7', '0.1.6'), 1);
  assert.equal(compareSemver('v0.1.7', '0.1.7'), 0);
  assert.equal(compareSemver('0.1.6', '0.1.7'), -1);
  assert.equal(compareSemver('0.10.0', '0.2.0'), 1);
});
