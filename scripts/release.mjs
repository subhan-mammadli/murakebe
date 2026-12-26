#!/usr/bin/env node
/**
 * Single-command release for Murakebe.
 *
 *   node scripts/release.mjs --version 0.1.7 [--publish] [--desktop] [--tag]
 *
 * Steps:
 * 1. Bump every package.json version, the server VERSION, Android
 *    versionName/versionCode, and the version labels on the public pages.
 * 2. Run typecheck, all tests (including script tests), the web build stamped
 *    with the monotonic bundle version, smoke, and the canary.
 * 3. Build the signed release APK (and optionally Linux/Windows desktop
 *    artifacts) and collect them under release-artifacts/ with permanent
 *    names plus SHA256SUMS.txt.
 * 4. With --publish, write the Ed25519-signed docs/updates/{bundle,latest}.json
 *    (and beta/ when --channel beta) using the owner/CI signing key.
 * 5. With --tag, commit the version/docs changes and create the git tag.
 *
 * The script never pushes. Use --dry-run to print the plan without changing
 * anything.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import {
  assertEmbeddedKeyMatches,
  DEFAULT_ASSETS_DIR,
  DEFAULT_KEY_PATH,
  derivePublicKeyBase64,
  loadNotes,
  loadPrivateKey,
  manifestDirFor,
  publishApp,
  publishBundle,
  REPO_ROOT,
  readRootVersion,
  sha256File,
} from './publish-update.mjs';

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
const PERMANENT_ASSETS = ['murakebe.apk', 'Murakebe.AppImage', 'Murakebe.deb', 'Murakebe.exe'];

const HELP = `Murakebe release

Usage: node scripts/release.mjs [options]

Options:
  --version X.Y.Z            Target version (default: patch bump of root package.json)
  --version-code N           Android versionCode (default: current + 1 on version change)
  --channel stable|beta      Release channel (default: stable)
  --bundle-version N         Web bundle version (default: existing bundleVersion + 1)
  --min-app-version X.Y.Z    Minimum APK version for the live bundle (default: target version)
  --min-supported-version X.Y.Z  Oldest app version still supported (default: previous version)
  --notes-tr-file PATH / --notes-en-file PATH
                             Release notes (default: docs/release-notes/<version>.{tr,en}.md)
  --key PATH                 Update signing key (default: $MURAKEBE_UPDATE_KEY or ${DEFAULT_KEY_PATH})
  --desktop                  Also build Linux (AppImage + deb) and Windows (exe) desktop artifacts
  --publish                  Write signed docs/updates manifests after building
  --tag                      Commit the version/docs changes and create tag v<version>
  --skip-checks              Skip typecheck/tests/web build/smoke/canary
  --skip-android             Skip the Android APK build
  --allow-dirty              Allow running with uncommitted changes
  --dry-run                  Print the plan and exit without changing files
  --help                     Show this help
`;

function run(command, args, { cwd = REPO_ROOT, env = process.env, allowFailure = false } = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.error) {
    if (allowFailure) return false;
    throw new Error(`${command} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    if (allowFailure) return false;
    throw new Error(`${command} ${args.join(' ')} exited with ${result.status}`);
  }
  return true;
}

function capture(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: REPO_ROOT, encoding: 'utf8', ...options });
  if (result.error) throw new Error(`${command} failed: ${result.error.message}`);
  return result;
}

export function bumpPatch(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!match) throw new Error(`Cannot bump version ${version}`);
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
}

export function readVersionCode(root = REPO_ROOT) {
  const text = readFileSync(join(root, 'apps/android/android/app/build.gradle'), 'utf8');
  const match = /versionCode\s+(\d+)/.exec(text);
  return match ? Number(match[1]) : 0;
}

export function readBundleVersion(channel, root = REPO_ROOT) {
  const manifestPath = join(manifestDirFor(join(root, 'docs/updates'), channel), 'bundle.json');
  if (!existsSync(manifestPath)) return 0;
  try {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const value = Number(parsed.bundleVersion);
    return Number.isInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function replaceExact(file, pattern, replacement, root = REPO_ROOT) {
  const full = join(root, file);
  if (!existsSync(full)) return false;
  const before = readFileSync(full, 'utf8');
  const after = before.replace(pattern, replacement);
  if (after === before) return false;
  writeFileSync(full, after);
  return true;
}

export function bumpVersions(version, versionCode, root = REPO_ROOT) {
  const changed = [];
  for (const file of VERSION_FILES) {
    const full = join(root, file);
    if (!existsSync(full)) continue;
    const json = JSON.parse(readFileSync(full, 'utf8'));
    if (json.version === version) continue;
    json.version = version;
    writeFileSync(full, `${JSON.stringify(json, null, 2)}\n`);
    changed.push(file);
  }
  if (
    replaceExact(
      'apps/server/src/index.ts',
      /const VERSION = '[^']+';/,
      `const VERSION = '${version}';`,
      root,
    )
  ) {
    changed.push('apps/server/src/index.ts');
  }
  if (
    replaceExact(
      'apps/android/android/app/build.gradle',
      /versionName "[^"]+"/,
      `versionName "${version}"`,
      root,
    )
  ) {
    changed.push('apps/android/android/app/build.gradle (versionName)');
  }
  if (
    replaceExact(
      'apps/android/android/app/build.gradle',
      /versionCode \d+/,
      `versionCode ${versionCode}`,
      root,
    )
  ) {
    changed.push('apps/android/android/app/build.gradle (versionCode)');
  }
  for (const file of ['docs/index.html', 'docs/privacy.html']) {
    let changedFile = false;
    changedFile =
      replaceExact(file, /v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/g, `v${version}`, root) ||
      changedFile;
    changedFile =
      replaceExact(
        file,
        /("version"(?:<\/span>)?\s*:\s*")\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?(")/g,
        `$1${version}$2`,
        root,
      ) || changedFile;
    if (changedFile) changed.push(file);
  }
  if (
    replaceExact(
      'apps/desktop/README.md',
      /Murakebe-\d+\.\d+\.\d+-x86_64\.AppImage/g,
      `Murakebe-${version}-x86_64.AppImage`,
      root,
    )
  ) {
    changed.push('apps/desktop/README.md');
  }
  return changed;
}

function androidEnv() {
  const env = { ...process.env };
  const keyDir = join(homedir(), '.android-keys');
  const localKeystore = join(keyDir, 'murakebe.jks');
  const localPassFile = join(keyDir, '.murakebe.pass');
  if (!env.MURAKABE_KEYSTORE && existsSync(localKeystore)) {
    env.MURAKABE_KEYSTORE = localKeystore;
    if (existsSync(localPassFile)) {
      const password = readFileSync(localPassFile, 'utf8').trim();
      env.MURAKABE_KEYSTORE_PASSWORD ??= password;
      env.MURAKABE_KEY_PASSWORD ??= password;
    }
    env.MURAKABE_KEY_ALIAS ??= 'murakebe';
  }
  return env;
}

function ensureAndroidLocalProperties() {
  const file = join(REPO_ROOT, 'apps/android/android/local.properties');
  if (existsSync(file) || !process.env.ANDROID_HOME) return;
  writeFileSync(file, `sdk.dir=${process.env.ANDROID_HOME}\n`);
}

function ensurePnpmWrapper() {
  const which = capture('which', ['pnpm']);
  if (which.status !== 0) throw new Error('pnpm not found in PATH');
  const resolved = realpathSync(which.stdout.trim());
  const candidates = [
    join(dirname(resolved), 'bin', 'pnpm.mjs'),
    join(dirname(resolved), 'pnpm.mjs'),
    resolved,
  ];
  const script = candidates.find((candidate) => existsSync(candidate));
  if (!script) throw new Error('Could not locate the pnpm script');
  const dir = mkdtempSync(join(tmpdir(), 'murakebe-pnpm-'));
  const wrapper = join(dir, 'pnpm');
  writeFileSync(wrapper, `#!/bin/sh\nexec node ${JSON.stringify(script)} "$@"\n`);
  chmodSync(wrapper, 0o755);
  return dir;
}

function findDesktopArtifact(version, extension) {
  const releaseDir = join(REPO_ROOT, 'apps/desktop/release');
  if (!existsSync(releaseDir)) return null;
  const prefix = `Murakebe-${version}-`;
  const match = readdirSync(releaseDir).find(
    (name) => name.startsWith(prefix) && name.endsWith(extension),
  );
  return match ? join(releaseDir, match) : null;
}

/**
 * The standard flavor is the phone release. An unflavored
 * `apk/release/app-release.apk` can linger from older builds, so never use it.
 */
export function findAndroidReleaseApk(root = REPO_ROOT) {
  return join(root, 'apps/android/android/app/build/outputs/apk/standard/release/app-release.apk');
}

function collectAndroidArtifacts(assetsDir) {
  const apk = findAndroidReleaseApk();
  if (!existsSync(apk)) throw new Error('Release APK was not found after the Gradle build');
  mkdirSync(assetsDir, { recursive: true });
  copyFileSync(apk, join(assetsDir, 'murakebe.apk'));
  console.log(`collected ${join(assetsDir, 'murakebe.apk')}`);
}

function collectDesktopArtifacts(version, assetsDir) {
  const mapping = [
    { ext: '.AppImage', name: 'Murakebe.AppImage' },
    { ext: '.deb', name: 'Murakebe.deb' },
    { ext: '.exe', name: 'Murakebe.exe' },
  ];
  mkdirSync(assetsDir, { recursive: true });
  for (const { ext, name } of mapping) {
    const source = findDesktopArtifact(version, ext);
    if (!source) {
      console.warn(`warning: no desktop ${ext} artifact for ${version}`);
      continue;
    }
    copyFileSync(source, join(assetsDir, name));
    console.log(`collected ${join(assetsDir, name)} from ${source}`);
  }
}

function writeChecksums(assetsDir) {
  const lines = [];
  for (const name of PERMANENT_ASSETS) {
    const file = join(assetsDir, name);
    if (!existsSync(file)) continue;
    lines.push(`${sha256File(file)}  ${name}`);
  }
  writeFileSync(join(assetsDir, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`);
  console.log(`${join(assetsDir, 'SHA256SUMS.txt')}:\n${lines.join('\n')}`);
}

function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      version: { type: 'string' },
      'version-code': { type: 'string' },
      channel: { type: 'string', default: 'stable' },
      'bundle-version': { type: 'string' },
      'min-app-version': { type: 'string' },
      'min-supported-version': { type: 'string' },
      'notes-tr-file': { type: 'string' },
      'notes-en-file': { type: 'string' },
      key: { type: 'string' },
      desktop: { type: 'boolean', default: false },
      publish: { type: 'boolean', default: false },
      tag: { type: 'boolean', default: false },
      'skip-checks': { type: 'boolean', default: false },
      'skip-android': { type: 'boolean', default: false },
      'allow-dirty': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(HELP);
    return 0;
  }

  const channel = values.channel;
  if (channel !== 'stable' && channel !== 'beta')
    throw new Error('--channel must be stable or beta');
  const currentVersion = readRootVersion();
  const version = values.version ?? bumpPatch(currentVersion);
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Invalid version: ${version}`);
  }
  const currentCode = readVersionCode();
  const versionCode =
    values['version-code'] != null
      ? Number(values['version-code'])
      : version === currentVersion
        ? currentCode
        : currentCode + 1;
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    throw new Error('--version-code must be a positive integer');
  }
  const bundleVersion =
    values['bundle-version'] != null
      ? Number(values['bundle-version'])
      : readBundleVersion(channel) + 1;
  if (!Number.isInteger(bundleVersion) || bundleVersion <= 0) {
    throw new Error('--bundle-version must be a positive integer');
  }
  const minAppVersion = values['min-app-version'] ?? version;
  const minSupportedVersion = values['min-supported-version'] ?? currentVersion;
  const assetsDir = join(REPO_ROOT, DEFAULT_ASSETS_DIR);
  const outDir = join(REPO_ROOT, 'docs/updates');
  const keyPath = values.key ?? process.env.MURAKEBE_UPDATE_KEY ?? DEFAULT_KEY_PATH;
  const dryRun = values['dry-run'];

  console.log('Release plan:');
  console.log(`  version:              ${currentVersion} -> ${version}`);
  console.log(`  channel:              ${channel}`);
  console.log(`  Android versionCode:  ${currentCode} -> ${versionCode}`);
  console.log(`  bundleVersion:        ${bundleVersion}`);
  console.log(`  minAppVersion:        ${minAppVersion}`);
  console.log(`  minSupportedVersion:  ${minSupportedVersion}`);
  console.log(`  assets:               ${assetsDir}`);
  console.log(`  publish manifests:    ${values.publish ? outDir : 'no'}`);
  console.log(`  desktop build:        ${values.desktop ? 'yes' : 'no'}`);
  console.log(`  checks:               ${values['skip-checks'] ? 'skipped' : 'yes'}`);
  console.log(`  android build:        ${values['skip-android'] ? 'skipped' : 'yes'}`);
  console.log(`  git tag:              ${values.tag ? `v${version}` : 'no'}`);
  console.log(`  signing key:          ${keyPath}`);

  if (dryRun) {
    console.log('\n[dry-run] no files were changed');
    return 0;
  }

  if (!values['allow-dirty']) {
    const status = capture('git', ['status', '--porcelain']);
    if (status.stdout.trim().length > 0) {
      throw new Error(
        'Working tree is not clean. Commit or stash changes first, or pass --allow-dirty.',
      );
    }
  }

  const changed = bumpVersions(version, versionCode);
  console.log(`\nBumped versions in: ${changed.join(', ') || 'no files'}`);

  if (!values['skip-checks']) {
    run('pnpm', ['typecheck']);
    run('pnpm', ['test']);
    run('pnpm', ['--filter', '@murakebe/web', 'build'], {
      env: { ...process.env, MURAKEBE_BUNDLE_VERSION: String(bundleVersion) },
    });
    run('bash', ['scripts/smoke.sh']);
    run(process.execPath, ['scripts/canary.mjs']);
  } else {
    // Even with checks skipped, the live bundle needs the stamped build.
    run('pnpm', ['--filter', '@murakebe/web', 'build'], {
      env: { ...process.env, MURAKEBE_BUNDLE_VERSION: String(bundleVersion) },
    });
  }

  mkdirSync(assetsDir, { recursive: true });
  if (!values['skip-android']) {
    run('pnpm', ['--filter', '@murakebe/android', 'sync']);
    ensureAndroidLocalProperties();
    run('./gradlew', ['assembleRelease'], {
      cwd: join(REPO_ROOT, 'apps/android/android'),
      env: androidEnv(),
    });
    collectAndroidArtifacts(assetsDir);
  }

  if (values.desktop) {
    const wrapperDir = ensurePnpmWrapper();
    const env = {
      ...process.env,
      PATH: `${wrapperDir}:${process.env.PATH ?? ''}`,
      ELECTRON_BUILDER_COMPRESSION_LEVEL: '5',
    };
    run('pnpm', ['--filter', 'murakebe-desktop', 'dist:linux'], { env });
    run('pnpm', ['--filter', 'murakebe-desktop', 'dist:win'], { env });
    collectDesktopArtifacts(version, assetsDir);
  }

  writeChecksums(assetsDir);

  if (values.publish) {
    const privateKey = loadPrivateKey(keyPath);
    const publicKeyBase64 = derivePublicKeyBase64(privateKey);
    assertEmbeddedKeyMatches(publicKeyBase64);
    const notes = loadNotes({
      version,
      notesTrFile: values['notes-tr-file'],
      notesEnFile: values['notes-en-file'],
    });
    const publishedAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const bundle = publishBundle({
      outDir,
      channel,
      version,
      bundleVersion,
      minAppVersion,
      publishedAt,
      privateKey,
      embeddedPublicKey: publicKeyBase64,
    });
    const app = publishApp({
      outDir,
      assetsDir,
      channel,
      version,
      minSupportedVersion,
      publishedAt,
      notes,
      privateKey,
      embeddedPublicKey: publicKeyBase64,
    });
    console.log(`\npublished ${bundle.manifestPath} (bundle v${bundle.manifest.bundleVersion})`);
    console.log(`published ${app.manifestPath} (${version})`);
  }

  if (values.tag) {
    run('git', ['add', '-A']);
    run('git', ['commit', '-m', `Release v${version}`]);
    run('git', ['tag', `v${version}`]);
    console.log(`\nCreated commit and tag v${version}. Push with: git push --follow-tags`);
  } else {
    console.log('\nNext steps:');
    console.log('  1. Review git diff (versions, docs/updates if --publish was used).');
    console.log(
      `  2. Commit and tag: git add -A && git commit -m "Release v${version}" && git tag v${version}`,
    );
    console.log('  3. Push: git push --follow-tags');
    console.log(
      `  4. Upload ${PERMANENT_ASSETS.join(', ')} and SHA256SUMS.txt from ${DEFAULT_ASSETS_DIR}/ to the GitHub release.`,
    );
  }
  return 0;
}

const invokedDirectly =
  process.argv[1] != null && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`\nrelease: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
