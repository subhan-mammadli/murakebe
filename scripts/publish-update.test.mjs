import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  buildZip,
  derivePublicKeyBase64,
  embeddedPublicKeys,
  publishApp,
  publishBundle,
  sha256Hex,
  verifyPublishedDir,
  verifySignature,
  writeKeyPair,
} from './publish-update.mjs';

function tempDir(t, prefix = 'murakebe-publish-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function makeRepo(t, publicKeyBase64) {
  const repoRoot = tempDir(t, 'murakebe-repo-');
  mkdirSync(join(repoRoot, 'packages/shared/src'), { recursive: true });
  mkdirSync(
    join(repoRoot, 'apps/android/android/app/src/main/java/io/github/subhanmammadli/murakebe'),
    { recursive: true },
  );
  writeFileSync(
    join(repoRoot, 'packages/shared/src/update.ts'),
    `export const UPDATE_PUBLIC_KEY_BASE64 = '${publicKeyBase64}';\n`,
  );
  writeFileSync(
    join(
      repoRoot,
      'apps/android/android/app/src/main/java/io/github/subhanmammadli/murakebe/WebBundleManager.kt',
    ),
    `object WebBundleManager {\n    const val UPDATE_PUBLIC_KEY_BASE64 = "${publicKeyBase64}"\n}\n`,
  );
  writeFileSync(join(repoRoot, 'package.json'), JSON.stringify({ version: '0.1.7' }));
  return repoRoot;
}

function makeDist(t, bundleVersion = 3) {
  const distDir = tempDir(t, 'murakebe-dist-');
  mkdirSync(join(distDir, 'assets'), { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><script type="module" src="/assets/index-abc.js"></script>' +
      '<link rel="stylesheet" href="/assets/index-abc.css"><div id="root"></div>',
  );
  writeFileSync(join(distDir, 'assets/index-abc.js'), 'console.log("murakebe");\n');
  writeFileSync(join(distDir, 'assets/index-abc.css'), 'body{margin:0}\n');
  writeFileSync(join(distDir, 'bundle-version.json'), JSON.stringify({ bundleVersion }));
  return distDir;
}

test('derives a raw 32-byte Ed25519 public key and signs/verifies', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const publicKeyBase64 = derivePublicKeyBase64(privateKey);
  assert.equal(Buffer.from(publicKeyBase64, 'base64').length, 32);
  assert.equal(
    publicKeyBase64,
    publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64'),
  );
  const message = Buffer.from('murakebe manifest bytes');
  const signature = sign(null, message, privateKey).toString('base64');
  assert.equal(verifySignature(message, signature, publicKeyBase64), true);
  assert.equal(verifySignature(Buffer.from('tampered'), signature, publicKeyBase64), false);
  assert.equal(verifySignature(message, 'not-base64', publicKeyBase64), false);
});

test('keygen writes a 0600 PKCS#8 key and refuses to overwrite it', (t) => {
  const dir = tempDir(t);
  const keyPath = join(dir, 'keys', 'update.ed25519');
  const publicKeyBase64 = writeKeyPair(keyPath);
  assert.equal(statSync(keyPath).mode & 0o777, 0o600);
  assert.match(readFileSync(keyPath, 'utf8'), /BEGIN PRIVATE KEY/);
  assert.equal(Buffer.from(publicKeyBase64, 'base64').length, 32);
  assert.throws(() => writeKeyPair(keyPath), /Refusing to overwrite/);
});

test('zip output is deterministic regardless of entry order', () => {
  const entries = [
    { name: 'index.html', data: '<html></html>' },
    { name: 'assets/index.js', data: 'console.log("ok")' },
    { name: 'assets/index.css', data: 'body{}' },
  ];
  const first = buildZip(entries);
  const second = buildZip([...entries].reverse());
  assert.deepEqual(first, second);
  assert.equal(first.readUInt32LE(0), 0x04034b50);
  // Fixed 1980-01-01 timestamp in the first local header.
  assert.equal(first.readUInt16LE(10), 0);
  assert.equal(first.readUInt16LE(12), 0x0021);
  assert.throws(() => buildZip([{ name: '../evil', data: 'x' }]), /Unsafe zip entry/);
  assert.throws(
    () =>
      buildZip([
        { name: 'a', data: '1' },
        { name: 'a', data: '2' },
      ]),
    /Duplicate/,
  );
});

test('publishes a signed bundle and verifies it; downgrades are refused', (t) => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const publicKeyBase64 = derivePublicKeyBase64(privateKey);
  const repoRoot = makeRepo(t, publicKeyBase64);
  const distDir = makeDist(t, 3);
  const outDir = join(repoRoot, 'docs/updates');

  assert.deepEqual(embeddedPublicKeys(repoRoot), {
    shared: publicKeyBase64,
    android: publicKeyBase64,
  });

  const result = publishBundle({
    repoRoot,
    distDir,
    outDir,
    channel: 'stable',
    version: '0.1.7',
    bundleVersion: 3,
    minAppVersion: '0.1.7',
    publishedAt: '2026-12-26T12:00:00Z',
    privateKey,
  });
  assert.equal(result.manifest.url, 'bundle.zip');
  assert.equal(result.manifest.bundleVersion, 3);
  assert.equal(result.entries, 4);
  const zipBytes = readFileSync(join(outDir, 'bundle.zip'));
  assert.equal(result.manifest.size, zipBytes.length);
  assert.equal(result.manifest.sha256, sha256Hex(zipBytes));

  const manifestBytes = readFileSync(join(outDir, 'bundle.json'));
  const signature = readFileSync(join(outDir, 'bundle.json.sig'), 'utf8');
  assert.equal(verifySignature(manifestBytes, signature, publicKeyBase64), true);

  const report = verifyPublishedDir({ outDir, channel: 'stable', publicKeyBase64 });
  assert.equal(report.length, 1);
  assert.equal(report[0].name, 'bundle.json');

  // Same or older bundleVersion is refused without --force.
  assert.throws(
    () =>
      publishBundle({
        repoRoot,
        distDir,
        outDir,
        version: '0.1.7',
        bundleVersion: 3,
        privateKey,
      }),
    /Refusing to publish bundle/,
  );

  // dist/bundle-version.json must match the requested version.
  assert.throws(
    () =>
      publishBundle({
        repoRoot,
        distDir,
        outDir,
        version: '0.1.7',
        bundleVersion: 4,
        privateKey,
      }),
    /bundle-version\.json says 3/,
  );

  // Beta publishes under updates/beta and stays separate.
  const beta = publishBundle({
    repoRoot,
    distDir,
    outDir,
    channel: 'beta',
    version: '0.1.7',
    bundleVersion: 3,
    privateKey,
  });
  assert.equal(beta.manifestPath, join(outDir, 'beta', 'bundle.json'));
  assert.equal(verifyPublishedDir({ outDir, channel: 'beta', publicKeyBase64 }).length, 1);
});

test('publishes latest.json with platform assets and verifies it', (t) => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const publicKeyBase64 = derivePublicKeyBase64(privateKey);
  const repoRoot = makeRepo(t, publicKeyBase64);
  const outDir = join(repoRoot, 'docs/updates');
  const assetsDir = tempDir(t, 'murakebe-assets-');
  writeFileSync(join(assetsDir, 'murakebe.apk'), 'fake apk bytes');
  writeFileSync(join(assetsDir, 'Murakebe.exe'), 'fake exe bytes');

  const result = publishApp({
    repoRoot,
    outDir,
    assetsDir,
    channel: 'stable',
    version: '0.1.7',
    minSupportedVersion: '0.1.6',
    publishedAt: '2026-12-26T12:00:00Z',
    notes: { tr: 'Türkçe notlar', en: 'English notes' },
    privateKey,
  });
  assert.deepEqual(Object.keys(result.manifest.platforms), ['android', 'windows']);
  assert.equal(result.manifest.platforms.android.size, 'fake apk bytes'.length);
  assert.equal(result.manifest.platforms.android.sha256, sha256Hex(Buffer.from('fake apk bytes')));
  assert.match(
    result.manifest.platforms.android.url,
    /^https:\/\/github\.com\/subhan-mammadli\/murakebe\/releases\/latest\/download\/murakebe\.apk$/,
  );
  assert.equal(result.manifest.minSupportedVersion, '0.1.6');
  assert.equal(result.manifest.notes.tr, 'Türkçe notlar');

  const manifestBytes = readFileSync(join(outDir, 'latest.json'));
  assert.equal(
    verifySignature(
      manifestBytes,
      readFileSync(join(outDir, 'latest.json.sig'), 'utf8'),
      publicKeyBase64,
    ),
    true,
  );
  assert.equal(
    verifyPublishedDir({ outDir, channel: 'stable', publicKeyBase64 })[0].name,
    'latest.json',
  );

  // Publishing the same or an older version is refused unless forced.
  assert.throws(
    () =>
      publishApp({
        repoRoot,
        outDir,
        assetsDir,
        version: '0.1.7',
        notes: { tr: '', en: '' },
        privateKey,
      }),
    /already has 0\.1\.7/,
  );
  assert.throws(
    () =>
      publishApp({
        repoRoot,
        outDir,
        assetsDir,
        version: '0.1.6',
        notes: { tr: '', en: '' },
        privateKey,
      }),
    /downgrades are blocked/,
  );

  // Republishing with --force keeps the previous minSupportedVersion by default.
  const forced = publishApp({
    repoRoot,
    outDir,
    assetsDir,
    version: '0.1.7',
    notes: { tr: 'yeni', en: 'new' },
    privateKey,
    force: true,
  });
  assert.equal(forced.manifest.minSupportedVersion, '0.1.6');

  // Empty assets are refused unless explicitly allowed.
  assert.throws(
    () =>
      publishApp({
        repoRoot,
        outDir,
        assetsDir: tempDir(t, 'murakebe-empty-'),
        version: '0.1.8',
        notes: { tr: '', en: '' },
        privateKey,
      }),
    /No release assets found/,
  );
});

test('refuses to publish when the key does not match the embedded public key', (t) => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const other = generateKeyPairSync('ed25519');
  const repoRoot = makeRepo(t, derivePublicKeyBase64(other.privateKey));
  const distDir = makeDist(t, 1);
  assert.throws(
    () =>
      publishBundle({
        repoRoot,
        distDir,
        outDir: join(repoRoot, 'docs/updates'),
        version: '0.1.7',
        bundleVersion: 1,
        privateKey,
      }),
    /Update public key mismatch/,
  );
});

test('dry-run writes nothing and tampered manifests fail verification', (t) => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const publicKeyBase64 = derivePublicKeyBase64(privateKey);
  const repoRoot = makeRepo(t, publicKeyBase64);
  const distDir = makeDist(t, 2);
  const outDir = join(repoRoot, 'docs/updates');
  const result = publishBundle({
    repoRoot,
    distDir,
    outDir,
    version: '0.1.7',
    bundleVersion: 2,
    privateKey,
    dryRun: true,
  });
  assert.equal(result.dryRun, true);
  assert.equal(existsSync(outDir), false);

  publishBundle({
    repoRoot,
    distDir,
    outDir,
    version: '0.1.7',
    bundleVersion: 2,
    privateKey,
  });
  const manifestPath = join(outDir, 'bundle.json');
  writeFileSync(manifestPath, readFileSync(manifestPath, 'utf8').replace('"stable"', '"beta"'));
  assert.throws(
    () => verifyPublishedDir({ outDir, publicKeyBase64 }),
    /Signature verification failed/,
  );
});
