#!/usr/bin/env node
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from 'node:crypto';
/**
 * Signed update publisher.
 *
 * Builds and signs the two documents the apps read from GitHub Pages:
 * - `bundle.json` + `bundle.zip`: the live web bundle (Vite `dist/`);
 * - `latest.json`: the current app build per platform, with size and SHA-256.
 *
 * Both manifests carry a detached Ed25519 signature (`<name>.sig`, base64 over
 * the exact manifest bytes). The private key lives outside the repository
 * (`~/.android-keys/murakebe-update.ed25519` locally, a CI secret in Actions);
 * only the public key is embedded in `packages/shared` and the Android app.
 *
 * Usage:
 *   node scripts/publish-update.mjs keygen [--key PATH]
 *   node scripts/publish-update.mjs pubkey [--key PATH]
 *   node scripts/publish-update.mjs publish [--channel stable|beta] [--version X.Y.Z]
 *     [--bundle-version N] [--min-app-version X.Y.Z] [--min-supported-version X.Y.Z]
 *     [--assets-dir DIR] [--dist DIR] [--out DIR] [--dry-run] [--force]
 *     [--skip-bundle] [--skip-app] [--notes-tr TEXT] [--notes-en TEXT]
 *   node scripts/publish-update.mjs verify [--out DIR] [--channel stable|beta]
 */
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { deflateRawSync } from 'node:zlib';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_KEY_PATH = join(homedir(), '.android-keys', 'murakebe-update.ed25519');
export const DEFAULT_UPDATE_BASE = 'https://subhan-mammadli.github.io/murakebe/updates';
export const DEFAULT_RELEASE_BASE =
  'https://github.com/subhan-mammadli/murakebe/releases/latest/download';
export const DEFAULT_ASSETS_DIR = 'release-artifacts';

/** Raw Ed25519 public key prefix in SubjectPublicKeyInfo DER. */
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const PUBLISHED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/** Permanent release asset names per platform (no version in the name). */
const PLATFORM_ASSETS = [
  { platform: 'android', asset: 'murakebe.apk' },
  { platform: 'windows', asset: 'Murakebe.exe' },
  { platform: 'linux', asset: 'Murakebe.AppImage' },
];

// ---------------------------------------------------------------------------
// Keys and signatures
// ---------------------------------------------------------------------------

export function derivePublicKeyBase64(privateKey) {
  const publicKey = createPublicKey(privateKey);
  const raw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  return raw.toString('base64');
}

export function publicKeyFromBase64(publicKeyBase64) {
  const raw = Buffer.from(publicKeyBase64, 'base64');
  if (raw.length !== 32) throw new Error('Ed25519 public key must be 32 bytes');
  return createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, raw]),
    format: 'der',
    type: 'spki',
  });
}

export function signBytes(bytes, privateKey) {
  return sign(null, bytes, privateKey).toString('base64');
}

export function verifySignature(bytes, signatureBase64, publicKeyBase64) {
  try {
    const signature = Buffer.from(signatureBase64.replace(/\s+/g, ''), 'base64');
    if (signature.length !== 64) return false;
    return verify(null, bytes, publicKeyFromBase64(publicKeyBase64), signature);
  } catch {
    return false;
  }
}

/** Generates a fresh Ed25519 key pair and writes the PKCS#8 PEM with mode 0600. */
export function writeKeyPair(keyPath) {
  if (existsSync(keyPath)) {
    throw new Error(`Refusing to overwrite existing key: ${keyPath}`);
  }
  mkdirSync(dirname(keyPath), { recursive: true, mode: 0o700 });
  const { privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  writeFileSync(keyPath, pem, { mode: 0o600 });
  chmodSync(keyPath, 0o600);
  return derivePublicKeyBase64(privateKey);
}

export function loadPrivateKey(keyPath) {
  if (!existsSync(keyPath)) {
    throw new Error(
      `Update signing key not found at ${keyPath}. Set --key or MURAKEBE_UPDATE_KEY, or run keygen.`,
    );
  }
  return createPrivateKey(readFileSync(keyPath, 'utf8'));
}

/** Reads the public key embedded in the web/shared code and the Android app. */
export function embeddedPublicKeys(repoRoot = REPO_ROOT) {
  const sharedPath = join(repoRoot, 'packages/shared/src/update.ts');
  const androidPath = join(
    repoRoot,
    'apps/android/android/app/src/main/java/io/github/subhanmammadli/murakebe/WebBundleManager.kt',
  );
  const sharedMatch = readFileSync(sharedPath, 'utf8').match(
    /UPDATE_PUBLIC_KEY_BASE64\s*=\s*'([A-Za-z0-9+/=]+)'/,
  );
  const androidMatch = readFileSync(androidPath, 'utf8').match(
    /UPDATE_PUBLIC_KEY_BASE64\s*=\s*"([A-Za-z0-9+/=]+)"/,
  );
  if (!sharedMatch || !androidMatch) {
    throw new Error('Could not find UPDATE_PUBLIC_KEY_BASE64 in shared or Android sources');
  }
  return { shared: sharedMatch[1], android: androidMatch[1] };
}

export function assertEmbeddedKeyMatches(publicKeyBase64, repoRoot = REPO_ROOT) {
  const embedded = embeddedPublicKeys(repoRoot);
  if (embedded.shared !== publicKeyBase64 || embedded.android !== publicKeyBase64) {
    throw new Error(
      'Update public key mismatch: the signing key does not match the key embedded in ' +
        `packages/shared/src/update.ts (${embedded.shared}) or WebBundleManager.kt ` +
        `(${embedded.android}); derived ${publicKeyBase64}`,
    );
  }
  return embedded;
}

// ---------------------------------------------------------------------------
// Deterministic zip
// ---------------------------------------------------------------------------

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    c = CRC_TABLE[(c ^ buffer[index]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function validateEntryName(name) {
  if (
    !name ||
    name.includes('\u0000') ||
    name.includes('\\') ||
    name.startsWith('/') ||
    name.endsWith('/')
  ) {
    throw new Error(`Unsafe zip entry name: ${JSON.stringify(name)}`);
  }
  if (name.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new Error(`Unsafe zip entry name: ${JSON.stringify(name)}`);
  }
}

/**
 * Builds a zip archive with fixed timestamps, sorted entries and a fixed
 * permission mode, so the same input tree always yields the same bytes.
 */
export function buildZip(entries) {
  const sorted = entries
    .map((entry) => ({
      name: String(entry.name).replaceAll('\\', '/'),
      data: Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data),
    }))
    .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  if (sorted.length === 0) throw new Error('Cannot build an empty zip');
  if (sorted.length > 0xffff) throw new Error('Too many zip entries');

  const seen = new Set();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of sorted) {
    validateEntryName(entry.name);
    if (seen.has(entry.name)) throw new Error(`Duplicate zip entry: ${entry.name}`);
    seen.add(entry.name);

    const nameBytes = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const deflated = deflateRawSync(entry.data, { level: 9 });
    const useDeflate = deflated.length < entry.data.length;
    const method = useDeflate ? 8 : 0;
    const body = useDeflate ? deflated : entry.data;
    if (entry.data.length > 0xffffffff || body.length > 0xffffffff) {
      throw new Error(`Zip entry too large: ${entry.name}`);
    }

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10); // 00:00:00
    local.writeUInt16LE(0x0021, 12); // 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBytes, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // made by Unix, 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);

    offset += local.length + nameBytes.length + body.length;
    if (offset > 0xffffffff) throw new Error('Zip archive too large (zip64 is not supported)');
  }

  const centralDirectory = Buffer.concat(centralParts);
  if (centralDirectory.length > 0xffffffff) throw new Error('Zip central directory too large');
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function sha256File(filePath) {
  const hash = createHash('sha256');
  const fd = openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    while (true) {
      const read = readSync(fd, buffer, 0, buffer.length, null);
      if (read <= 0) break;
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

function collectFiles(root) {
  const entries = [];
  const visit = (dir) => {
    const children = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const child of children) {
      const full = join(dir, child.name);
      if (child.isSymbolicLink())
        throw new Error(`Symlinks are not allowed in the bundle: ${full}`);
      if (child.isDirectory()) {
        visit(full);
      } else if (child.isFile()) {
        const name = relative(root, full).split(sep).join('/');
        entries.push({ name, data: readFileSync(full) });
      } else {
        throw new Error(`Unsupported file type in the bundle: ${full}`);
      }
    }
  };
  visit(root);
  return entries;
}

export function referencedAssets(html) {
  const regex = /(?:src|href)\s*=\s*["'](\/assets\/[^"'?#]+)["']/g;
  const found = new Set();
  for (const match of html.matchAll(regex)) found.add(match[1]);
  return [...found];
}

export function validateDist(distDir) {
  const index = join(distDir, 'index.html');
  if (!existsSync(index)) throw new Error(`Web build not found: ${index} (run pnpm build)`);
  const html = readFileSync(index, 'utf8');
  if (html.trim().length === 0) throw new Error('index.html is empty');
  const assets = referencedAssets(html);
  if (assets.length === 0) throw new Error('index.html does not reference any /assets file');
  for (const asset of assets) {
    const file = join(distDir, asset.replace(/^\//, ''));
    if (!existsSync(file) || statSync(file).size <= 0) {
      throw new Error(`Referenced asset is missing or empty: ${asset}`);
    }
  }
  const versionFile = join(distDir, 'bundle-version.json');
  let bundleVersion = 0;
  if (existsSync(versionFile)) {
    try {
      const parsed = JSON.parse(readFileSync(versionFile, 'utf8'));
      const value = Number(parsed.bundleVersion);
      if (Number.isInteger(value) && value > 0) bundleVersion = value;
    } catch {
      // handled by the caller requiring a positive version
    }
  }
  return { assets, bundleVersion };
}

function writeAtomic(target, data) {
  mkdirSync(dirname(target), { recursive: true });
  const tmp = `${target}.tmp-${process.pid}`;
  writeFileSync(tmp, data);
  renameSync(tmp, target);
}

function isoNow() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function compareSemver(left, right) {
  const parse = (value) =>
    String(value)
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => Number.parseInt(part.replace(/[^0-9].*$/, ''), 10) || 0);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function readRootVersion(repoRoot = REPO_ROOT) {
  return JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version;
}

function assertVersion(value, label) {
  if (typeof value !== 'string' || !VERSION_PATTERN.test(value)) {
    throw new Error(`${label} must look like 0.1.7 (got ${JSON.stringify(value)})`);
  }
}

function assertPublishedAt(value) {
  if (!PUBLISHED_AT_PATTERN.test(value)) {
    throw new Error(`publishedAt must be an ISO UTC timestamp (got ${JSON.stringify(value)})`);
  }
}

export function manifestDirFor(outDir, channel) {
  if (channel !== 'stable' && channel !== 'beta') {
    throw new Error(`Invalid channel: ${channel}`);
  }
  return channel === 'beta' ? join(outDir, 'beta') : outDir;
}

export function defaultNotes(version) {
  return {
    tr: `Murakebe ${version} güncellemesi.`,
    en: `Murakebe ${version} update.`,
  };
}

export function loadNotes({
  repoRoot = REPO_ROOT,
  version,
  notesTr,
  notesEn,
  notesTrFile,
  notesEnFile,
}) {
  const fallback = defaultNotes(version);
  const fromFile = (file) => {
    if (!file) return undefined;
    const full = resolve(repoRoot, file);
    if (!existsSync(full)) throw new Error(`Notes file not found: ${full}`);
    return readFileSync(full, 'utf8').trim();
  };
  const autoTr = join(repoRoot, 'docs/release-notes', `${version}.tr.md`);
  const autoEn = join(repoRoot, 'docs/release-notes', `${version}.en.md`);
  const tr =
    notesTr ??
    fromFile(notesTrFile) ??
    (existsSync(autoTr) ? readFileSync(autoTr, 'utf8').trim() : '') ??
    '';
  const en =
    notesEn ??
    fromFile(notesEnFile) ??
    (existsSync(autoEn) ? readFileSync(autoEn, 'utf8').trim() : '') ??
    '';
  const result = { tr: tr || fallback.tr, en: en || fallback.en };
  if (result.tr.length > 8000 || result.en.length > 8000) {
    throw new Error('Release notes are limited to 8000 characters per language');
  }
  return result;
}

// ---------------------------------------------------------------------------
// Bundle publishing
// ---------------------------------------------------------------------------

export function publishBundle({
  repoRoot = REPO_ROOT,
  distDir = join(repoRoot, 'apps/web/dist'),
  outDir = join(repoRoot, 'docs/updates'),
  channel = 'stable',
  version = readRootVersion(repoRoot),
  bundleVersion,
  minAppVersion = version,
  publishedAt = isoNow(),
  privateKey,
  embeddedPublicKey,
  verifyEmbeddedKey = true,
  force = false,
  dryRun = false,
}) {
  assertVersion(version, 'version');
  assertVersion(minAppVersion, 'minAppVersion');
  assertPublishedAt(publishedAt);
  if (!privateKey) throw new Error('privateKey is required');
  if (verifyEmbeddedKey) {
    const derived = derivePublicKeyBase64(privateKey);
    assertEmbeddedKeyMatches(embeddedPublicKey ?? derived, repoRoot);
  }
  if (channel !== 'stable' && channel !== 'beta') throw new Error(`Invalid channel: ${channel}`);

  const dist = validateDist(distDir);
  const requested = bundleVersion == null ? dist.bundleVersion : Number(bundleVersion);
  if (!Number.isInteger(requested) || requested <= 0) {
    throw new Error(
      'bundleVersion must be a positive integer. Pass --bundle-version N or rebuild the web ' +
        'app with MURAKEBE_BUNDLE_VERSION=N.',
    );
  }
  if (dist.bundleVersion > 0 && dist.bundleVersion !== requested) {
    throw new Error(
      `dist/bundle-version.json says ${dist.bundleVersion} but --bundle-version is ${requested}; ` +
        'rebuild with MURAKEBE_BUNDLE_VERSION set to the same number.',
    );
  }

  const manifestDir = manifestDirFor(outDir, channel);
  const manifestPath = join(manifestDir, 'bundle.json');
  if (existsSync(manifestPath)) {
    let existing;
    try {
      existing = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch {
      existing = null;
    }
    if (existing && Number(existing.bundleVersion) >= requested && !force) {
      throw new Error(
        `Refusing to publish bundle v${requested}: ${relative(repoRoot, manifestPath)} already ` +
          `has bundleVersion ${existing.bundleVersion} (downgrades are blocked).`,
      );
    }
  }

  const entries = collectFiles(distDir);
  const zip = buildZip(entries);
  if (zip.length > 128 * 1024 * 1024) {
    throw new Error(`Bundle zip is too large: ${zip.length} bytes (limit 128 MiB)`);
  }
  const sha256 = sha256Hex(zip);
  const manifest = {
    schema: 1,
    channel,
    version,
    bundleVersion: requested,
    minAppVersion,
    publishedAt,
    url: 'bundle.zip',
    size: zip.length,
    sha256,
  };
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  const signature = signBytes(Buffer.from(manifestText, 'utf8'), privateKey);
  const zipPath = join(manifestDir, 'bundle.zip');
  const signaturePath = `${manifestPath}.sig`;

  if (!dryRun) {
    writeAtomic(zipPath, zip);
    writeAtomic(manifestPath, manifestText);
    writeAtomic(signaturePath, `${signature}\n`);
    const check = verifySignature(
      readFileSync(manifestPath),
      readFileSync(signaturePath, 'utf8'),
      derivePublicKeyBase64(privateKey),
    );
    if (!check) throw new Error('Generated bundle signature did not verify');
  }

  return {
    manifest,
    manifestText,
    signature,
    manifestPath,
    signaturePath,
    zipPath,
    entries: entries.length,
    dryRun,
  };
}

// ---------------------------------------------------------------------------
// App manifest publishing
// ---------------------------------------------------------------------------

export function publishApp({
  repoRoot = REPO_ROOT,
  outDir = join(repoRoot, 'docs/updates'),
  assetsDir = join(repoRoot, DEFAULT_ASSETS_DIR),
  urlBase = DEFAULT_RELEASE_BASE,
  channel = 'stable',
  version = readRootVersion(repoRoot),
  minSupportedVersion,
  publishedAt = isoNow(),
  notes,
  privateKey,
  embeddedPublicKey,
  verifyEmbeddedKey = true,
  force = false,
  allowEmptyAssets = false,
  dryRun = false,
}) {
  assertVersion(version, 'version');
  assertPublishedAt(publishedAt);
  if (!privateKey) throw new Error('privateKey is required');
  if (verifyEmbeddedKey) {
    const derived = derivePublicKeyBase64(privateKey);
    assertEmbeddedKeyMatches(embeddedPublicKey ?? derived, repoRoot);
  }
  if (channel !== 'stable' && channel !== 'beta') throw new Error(`Invalid channel: ${channel}`);
  if (!urlBase.startsWith('https://')) throw new Error('--url-base must use https');
  if (!notes || typeof notes.tr !== 'string' || typeof notes.en !== 'string') {
    throw new Error('notes.tr and notes.en are required');
  }

  const manifestDir = manifestDirFor(outDir, channel);
  const manifestPath = join(manifestDir, 'latest.json');
  let existing = null;
  if (existsSync(manifestPath)) {
    try {
      existing = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch {
      existing = null;
    }
  }

  const minVersion =
    minSupportedVersion ??
    (existing && VERSION_PATTERN.test(String(existing.minSupportedVersion))
      ? existing.minSupportedVersion
      : '0.0.0');
  assertVersion(minVersion, 'minSupportedVersion');

  if (existing && VERSION_PATTERN.test(String(existing.version)) && !force) {
    const cmp = compareSemver(version, existing.version);
    if (cmp < 0) {
      throw new Error(
        `Refusing to publish ${version}: ${relative(repoRoot, manifestPath)} already has ` +
          `${existing.version} (downgrades are blocked).`,
      );
    }
    if (cmp === 0) {
      throw new Error(
        `${relative(repoRoot, manifestPath)} already has ${version}; pass --force to republish.`,
      );
    }
  }

  const base = urlBase.replace(/\/+$/, '');
  const platforms = {};
  for (const { platform, asset } of PLATFORM_ASSETS) {
    const file = join(assetsDir, asset);
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    const size = statSync(file).size;
    if (size <= 0) throw new Error(`Asset is empty: ${file}`);
    if (size > 512 * 1024 * 1024) throw new Error(`Asset is larger than 512 MiB: ${file}`);
    platforms[platform] = { url: `${base}/${asset}`, size, sha256: sha256File(file) };
  }
  if (Object.keys(platforms).length === 0 && !allowEmptyAssets) {
    throw new Error(
      `No release assets found in ${assetsDir} (expected ${PLATFORM_ASSETS.map((a) => a.asset).join(', ')}). ` +
        'Build them first or pass --allow-empty-assets.',
    );
  }

  const manifest = {
    schema: 1,
    version,
    channel,
    minSupportedVersion: minVersion,
    publishedAt,
    notes: { tr: notes.tr.slice(0, 8000), en: notes.en.slice(0, 8000) },
    platforms,
  };
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  const signature = signBytes(Buffer.from(manifestText, 'utf8'), privateKey);
  const signaturePath = `${manifestPath}.sig`;

  if (!dryRun) {
    writeAtomic(manifestPath, manifestText);
    writeAtomic(signaturePath, `${signature}\n`);
    const check = verifySignature(
      readFileSync(manifestPath),
      readFileSync(signaturePath, 'utf8'),
      derivePublicKeyBase64(privateKey),
    );
    if (!check) throw new Error('Generated latest.json signature did not verify');
  }

  return { manifest, manifestText, signature, manifestPath, signaturePath, dryRun };
}

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------

export function verifyPublishedDir({ outDir, channel = 'stable', publicKeyBase64 }) {
  const manifestDir = manifestDirFor(outDir, channel);
  const report = [];
  const checkOne = (name, validate) => {
    const manifestPath = join(manifestDir, name);
    const signaturePath = `${manifestPath}.sig`;
    if (!existsSync(manifestPath)) return;
    const bytes = readFileSync(manifestPath);
    if (!existsSync(signaturePath)) throw new Error(`Missing signature: ${signaturePath}`);
    if (!verifySignature(bytes, readFileSync(signaturePath, 'utf8'), publicKeyBase64)) {
      throw new Error(`Signature verification failed: ${manifestPath}`);
    }
    const parsed = JSON.parse(bytes.toString('utf8'));
    validate(parsed);
    report.push({ name, manifestPath, manifest: parsed });
  };

  checkOne('bundle.json', (manifest) => {
    if (manifest.schema !== 1) throw new Error('bundle.json: unsupported schema');
    if (manifest.channel !== channel) throw new Error('bundle.json: channel mismatch');
    if (!Number.isInteger(manifest.bundleVersion) || manifest.bundleVersion <= 0) {
      throw new Error('bundle.json: invalid bundleVersion');
    }
    if (!SHA256_PATTERN.test(String(manifest.sha256)))
      throw new Error('bundle.json: invalid sha256');
    const url = String(manifest.url);
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//') || url.split('/').includes('..')) {
      throw new Error('bundle.json: invalid bundle url');
    }
    const zipPath = join(manifestDir, url);
    if (!existsSync(zipPath)) throw new Error(`bundle.json: zip missing at ${zipPath}`);
    const size = statSync(zipPath).size;
    if (size !== manifest.size) throw new Error('bundle.json: zip size mismatch');
    if (sha256File(zipPath) !== String(manifest.sha256).toLowerCase()) {
      throw new Error('bundle.json: zip sha256 mismatch');
    }
  });

  checkOne('latest.json', (manifest) => {
    if (manifest.schema !== 1) throw new Error('latest.json: unsupported schema');
    if (manifest.channel !== channel) throw new Error('latest.json: channel mismatch');
    if (!VERSION_PATTERN.test(String(manifest.version)))
      throw new Error('latest.json: invalid version');
    if (!VERSION_PATTERN.test(String(manifest.minSupportedVersion))) {
      throw new Error('latest.json: invalid minSupportedVersion');
    }
    if (!PUBLISHED_AT_PATTERN.test(String(manifest.publishedAt))) {
      throw new Error('latest.json: invalid publishedAt');
    }
    if (typeof manifest.notes?.tr !== 'string' || typeof manifest.notes?.en !== 'string') {
      throw new Error('latest.json: notes must have tr and en');
    }
    for (const [platform, asset] of Object.entries(manifest.platforms ?? {})) {
      if (!['android', 'windows', 'linux'].includes(platform)) {
        throw new Error(`latest.json: unknown platform ${platform}`);
      }
      if (!String(asset.url).startsWith('https://'))
        throw new Error('latest.json: asset url not https');
      if (!Number.isInteger(asset.size) || asset.size <= 0)
        throw new Error('latest.json: bad size');
      if (!SHA256_PATTERN.test(String(asset.sha256))) throw new Error('latest.json: bad sha256');
    }
  });

  return report;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const HELP = `Signed update publisher

Commands:
  keygen    Generate an Ed25519 signing key (default: ${DEFAULT_KEY_PATH})
  pubkey    Print the derived public key and check it matches the embedded keys
  publish   Build/sign bundle.json + bundle.zip and/or latest.json (default)
  verify    Verify signatures and the bundle zip in an output directory

Options:
  --key PATH                    Private key (default: $MURAKEBE_UPDATE_KEY or ${DEFAULT_KEY_PATH})
  --channel stable|beta         Channel to publish/verify (default: stable)
  --version X.Y.Z               App version (default: root package.json)
  --bundle-version N            Monotonic web bundle version (default: dist/bundle-version.json)
  --min-app-version X.Y.Z       Minimum APK version for the bundle (default: --version)
  --min-supported-version X.Y.Z Oldest app version still supported (default: existing or 0.0.0)
  --dist DIR                    Web dist directory (default: apps/web/dist)
  --out DIR                     Output directory (default: docs/updates)
  --assets-dir DIR              Release assets (default: ${DEFAULT_ASSETS_DIR})
  --url-base URL                Release asset URL base
  --notes-tr TEXT / --notes-en TEXT
  --notes-tr-file PATH / --notes-en-file PATH
  --published-at ISO            Override the publication timestamp
  --skip-bundle / --skip-app    Publish only one of the two documents
  --allow-empty-assets          Allow latest.json with no platform assets
  --force                       Allow republishing the same bundle/app version
  --dry-run                     Do everything except writing files
`;

function parseCli(argv) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      key: { type: 'string' },
      channel: { type: 'string' },
      version: { type: 'string' },
      'bundle-version': { type: 'string' },
      'min-app-version': { type: 'string' },
      'min-supported-version': { type: 'string' },
      dist: { type: 'string' },
      out: { type: 'string' },
      'assets-dir': { type: 'string' },
      'url-base': { type: 'string' },
      'notes-tr': { type: 'string' },
      'notes-en': { type: 'string' },
      'notes-tr-file': { type: 'string' },
      'notes-en-file': { type: 'string' },
      'published-at': { type: 'string' },
      'skip-bundle': { type: 'boolean', default: false },
      'skip-app': { type: 'boolean', default: false },
      'allow-empty-assets': { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
}

function main(argv) {
  const { values, positionals } = parseCli(argv);
  const command = positionals[0] ?? 'publish';
  if (values.help || command === 'help') {
    console.log(HELP);
    return 0;
  }
  const keyPath = values.key ?? process.env.MURAKEBE_UPDATE_KEY ?? DEFAULT_KEY_PATH;

  if (command === 'keygen') {
    if (existsSync(keyPath)) {
      const publicKeyBase64 = derivePublicKeyBase64(loadPrivateKey(keyPath));
      console.log(`Key already exists: ${keyPath}`);
      console.log(`Public key: ${publicKeyBase64}`);
      return 0;
    }
    const publicKeyBase64 = writeKeyPair(keyPath);
    console.log(`Generated ${keyPath} (mode 0600)`);
    console.log(`Public key: ${publicKeyBase64}`);
    console.log('Keep the private key outside the repository and back it up.');
    return 0;
  }

  if (command === 'pubkey') {
    const publicKeyBase64 = derivePublicKeyBase64(loadPrivateKey(keyPath));
    console.log(`Public key: ${publicKeyBase64}`);
    const embedded = embeddedPublicKeys();
    console.log(`shared:  ${embedded.shared}`);
    console.log(`android: ${embedded.android}`);
    assertEmbeddedKeyMatches(publicKeyBase64);
    console.log('Embedded public keys match.');
    return 0;
  }

  if (command === 'verify') {
    const outDir = resolve(values.out ?? join(REPO_ROOT, 'docs/updates'));
    const channel = values.channel ?? 'stable';
    const publicKeyBase64 = embeddedPublicKeys().shared;
    const report = verifyPublishedDir({ outDir, channel, publicKeyBase64 });
    if (report.length === 0) {
      console.error(`No signed manifests found in ${outDir}`);
      return 1;
    }
    for (const item of report) console.log(`ok  ${item.manifestPath}`);
    return 0;
  }

  if (command !== 'publish') {
    console.error(`Unknown command: ${command}`);
    console.error(HELP);
    return 1;
  }

  const privateKey = loadPrivateKey(keyPath);
  const publicKeyBase64 = derivePublicKeyBase64(privateKey);
  assertEmbeddedKeyMatches(publicKeyBase64);

  const version = values.version ?? readRootVersion();
  const channel = values.channel ?? 'stable';
  const outDir = resolve(values.out ?? join(REPO_ROOT, 'docs/updates'));
  const publishedAt = values['published-at'] ?? isoNow();
  const notes = loadNotes({
    version,
    notesTr: values['notes-tr'],
    notesEn: values['notes-en'],
    notesTrFile: values['notes-tr-file'],
    notesEnFile: values['notes-en-file'],
  });

  const results = [];
  if (!values['skip-bundle']) {
    const result = publishBundle({
      distDir: resolve(values.dist ?? join(REPO_ROOT, 'apps/web/dist')),
      outDir,
      channel,
      version,
      bundleVersion: values['bundle-version'],
      minAppVersion: values['min-app-version'] ?? version,
      publishedAt,
      privateKey,
      embeddedPublicKey: publicKeyBase64,
      force: values.force,
      dryRun: values['dry-run'],
    });
    results.push({ kind: 'bundle', ...result });
  }
  if (!values['skip-app']) {
    const result = publishApp({
      outDir,
      assetsDir: resolve(values['assets-dir'] ?? join(REPO_ROOT, DEFAULT_ASSETS_DIR)),
      urlBase: values['url-base'] ?? DEFAULT_RELEASE_BASE,
      channel,
      version,
      minSupportedVersion: values['min-supported-version'],
      publishedAt,
      notes,
      privateKey,
      embeddedPublicKey: publicKeyBase64,
      force: values.force,
      allowEmptyAssets: values['allow-empty-assets'],
      dryRun: values['dry-run'],
    });
    results.push({ kind: 'app', ...result });
  }

  for (const result of results) {
    const prefix = result.dryRun ? '[dry-run] ' : '';
    if (result.kind === 'bundle') {
      console.log(
        `${prefix}bundle v${result.manifest.bundleVersion} (${result.manifest.channel}) -> ` +
          `${result.manifestPath} (${result.entries} files, ${result.manifest.size} bytes, sha256 ` +
          `${result.manifest.sha256})`,
      );
    } else {
      console.log(
        `${prefix}latest ${result.manifest.version} (${result.manifest.channel}) -> ` +
          `${result.manifestPath} (${Object.keys(result.manifest.platforms).join(', ') || 'no assets'})`,
      );
    }
  }
  return 0;
}

const invokedDirectly =
  process.argv[1] != null && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`publish-update: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
