import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  bumpPatch,
  bumpVersions,
  findAndroidReleaseApk,
  readBundleVersion,
  readVersionCode,
} from './release.mjs';

const VERSION_FILES = [
  'package.json',
  'apps/web/package.json',
  'apps/server/package.json',
  'apps/android/package.json',
  'apps/desktop/package.json',
  'apps/kids/package.json',
  'apps/telemetry/package.json',
  'packages/shared/package.json',
];

function writeFile(root, relative, content) {
  const full = join(root, relative);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, content);
}

function makeRepo(t) {
  const root = mkdtempSync(join(tmpdir(), 'murakebe-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of VERSION_FILES) {
    writeFile(root, file, `${JSON.stringify({ name: file, version: '0.1.6' }, null, 2)}\n`);
  }
  writeFile(root, 'apps/server/src/index.ts', "const VERSION = '0.1.6';\nexport { VERSION };\n");
  writeFile(
    root,
    'apps/android/android/app/build.gradle',
    'android {\n  defaultConfig {\n    versionCode 7\n    versionName "0.1.6"\n  }\n}\n',
  );
  writeFile(
    root,
    'docs/index.html',
    '<span>v0.1.6 · Android</span>\n<span class="k">"version"</span>: "0.1.6",\n',
  );
  writeFile(
    root,
    'docs/privacy.html',
    '<span>Gizlilik · v0.1.6</span>\n<span class="k">"version"</span>: "0.1.6",\n',
  );
  writeFile(root, 'apps/desktop/README.md', 'chmod +x Murakebe-0.1.6-x86_64.AppImage\n');
  writeFile(
    root,
    'docs/updates/bundle.json',
    `${JSON.stringify({ schema: 1, bundleVersion: 4 })}\n`,
  );
  return root;
}

test('bumps the patch version', () => {
  assert.equal(bumpPatch('0.1.6'), '0.1.7');
  assert.equal(bumpPatch('1.9.9'), '1.9.10');
  assert.throws(() => bumpPatch('latest'), /Cannot bump/);
});

test('reads Android versionCode and the next bundle version', (t) => {
  const root = makeRepo(t);
  assert.equal(readVersionCode(root), 7);
  assert.equal(readBundleVersion('stable', root), 4);
  assert.equal(readBundleVersion('beta', root), 0);
  writeFile(root, 'docs/updates/bundle.json', 'not json');
  assert.equal(readBundleVersion('stable', root), 0);
});

test('bumps every version field, page label and Android version together', (t) => {
  const root = makeRepo(t);
  const changed = bumpVersions('0.1.7', 8, root);
  assert.ok(changed.includes('package.json'));
  assert.ok(changed.includes('apps/android/android/app/build.gradle (versionCode)'));
  assert.ok(changed.includes('docs/index.html'));
  assert.ok(changed.includes('docs/privacy.html'));
  assert.ok(changed.includes('apps/desktop/README.md'));

  for (const file of VERSION_FILES) {
    assert.equal(JSON.parse(readFileSync(join(root, file), 'utf8')).version, '0.1.7');
  }
  assert.match(
    readFileSync(join(root, 'apps/server/src/index.ts'), 'utf8'),
    /const VERSION = '0\.1\.7';/,
  );
  const gradle = readFileSync(join(root, 'apps/android/android/app/build.gradle'), 'utf8');
  assert.match(gradle, /versionCode 8/);
  assert.match(gradle, /versionName "0\.1\.7"/);
  const index = readFileSync(join(root, 'docs/index.html'), 'utf8');
  assert.match(index, /v0\.1\.7 · Android/);
  assert.match(index, /"version"<\/span>: "0\.1\.7",/);
  assert.match(
    readFileSync(join(root, 'apps/desktop/README.md'), 'utf8'),
    /Murakebe-0\.1\.7-x86_64\.AppImage/,
  );

  // Running the bump again is a no-op.
  assert.deepEqual(bumpVersions('0.1.7', 8, root), []);
});

test('collects the standard-flavor release APK, never the stale unflavored one', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'murakebe-release-apk-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const standard = 'apps/android/android/app/build/outputs/apk/standard/release/app-release.apk';
  writeFile(root, standard, 'standard');
  writeFile(root, 'apps/android/android/app/build/outputs/apk/release/app-release.apk', 'stale');
  assert.equal(findAndroidReleaseApk(root), join(root, standard));
});
