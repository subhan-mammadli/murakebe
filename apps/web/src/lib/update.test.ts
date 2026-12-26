import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';

import type { LatestManifest } from '@murakebe/shared';

import { compareVersions, manifestUrl, updateStatusFor, verifyManifestSignature } from './update';

test('compares dotted versions with an optional v prefix', () => {
  assert.equal(compareVersions('0.1.5', '0.1.4'), 1);
  assert.equal(compareVersions('v0.1.5', '0.1.5'), 0);
  assert.equal(compareVersions('0.1.4', '0.1.5'), -1);
  assert.equal(compareVersions('0.2.0', '0.10.0'), -1);
  assert.equal(compareVersions('1.0.0', '0.99.99'), 1);
  assert.equal(compareVersions('0.1', '0.1.0'), 0);
  assert.equal(compareVersions('v1.2.3-beta', '1.2.3'), 0);
});

test('uses a separate signed manifest per channel', () => {
  assert.equal(
    manifestUrl('stable'),
    'https://subhan-mammadli.github.io/murakebe/updates/latest.json',
  );
  assert.equal(
    manifestUrl('beta'),
    'https://subhan-mammadli.github.io/murakebe/updates/beta/latest.json',
  );
});

test('verifies Ed25519 signatures over the exact manifest bytes', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const rawPublic = new Uint8Array(publicKey.export({ type: 'spki', format: 'der' }).subarray(-32));
  const text = JSON.stringify({ schema: 1, version: '0.1.7' });
  const signature = sign(null, Buffer.from(text, 'utf8'), privateKey).toString('base64');

  assert.equal(await verifyManifestSignature(text, signature, rawPublic), true);
  assert.equal(await verifyManifestSignature(`${text} `, signature, rawPublic), false);
  assert.equal(await verifyManifestSignature(text, 'not-base64', rawPublic), false);
});

const SHA = 'b'.repeat(64);
const manifest: LatestManifest = {
  schema: 1,
  version: '0.1.7',
  channel: 'stable',
  minSupportedVersion: '0.1.6',
  publishedAt: '2026-12-26T12:00:00Z',
  notes: { tr: 'Türkçe', en: 'English' },
  platforms: {
    android: {
      url: 'https://github.com/subhan-mammadli/murakebe/releases/latest/download/murakebe.apk',
      size: 1234,
      sha256: SHA,
    },
    windows: {
      url: 'https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.exe',
      size: 2345,
      sha256: SHA,
    },
  },
};

test('reports an available update with the platform asset and required flag', () => {
  const status = updateStatusFor(manifest, '0.1.6', 'android', 'stable');
  assert.equal(status.kind, 'available');
  if (status.kind !== 'available') return;
  assert.equal(status.version, '0.1.7');
  assert.equal(status.sha256, SHA);
  assert.equal(status.size, 1234);
  assert.equal(status.required, false);
  assert.equal(status.notes?.tr, 'Türkçe');

  const required = updateStatusFor(manifest, '0.1.5', 'windows', 'beta');
  assert.equal(required.kind, 'available');
  if (required.kind === 'available') {
    assert.equal(required.required, true);
    assert.equal(required.channel, 'beta');
    assert.equal(required.size, 2345);
  }
});

test('falls back to the releases page when the platform has no asset', () => {
  const status = updateStatusFor(manifest, '0.1.6', 'linux', 'stable');
  assert.equal(status.kind, 'available');
  if (status.kind === 'available') {
    assert.match(status.url, /\/releases\/latest$/);
    assert.equal(status.sha256, null);
    assert.equal(status.size, null);
  }
});

test('reports current when the manifest version is not newer', () => {
  assert.deepEqual(updateStatusFor(manifest, '0.1.7', 'android', 'stable'), {
    kind: 'current',
    version: '0.1.7',
  });
  assert.deepEqual(updateStatusFor(manifest, '0.2.0', 'android', 'stable'), {
    kind: 'current',
    version: '0.2.0',
  });
});
