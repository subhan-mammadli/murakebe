#!/usr/bin/env node
/**
 * Murakebe canary.
 *
 * Boots the local server (or targets CANARY_BASE_URL) and exercises the fixed
 * contract end to end: health, web shell, search, metadata for one stable
 * video, stream info, the DASH manifest (or progressive stream), and a short
 * Range read of both video and audio media. When CANARY_UPDATE_BASE_URL is
 * set, the signed `latest.json` and `bundle.json` (and the bundle zip) are
 * verified too.
 *
 * Exit 0 only when every check passes. On failure, prints every failing check
 * and optionally POSTs an alert to CANARY_WEBHOOK_URL.
 *
 * Usage:
 *   node scripts/canary.mjs [--base-url URL] [--query lofi] [--video ID]
 *     [--update-base URL] [--summary PATH]
 */
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_QUERY = 'lofi';
const DEFAULT_VIDEO = 'jNQXAC9IVRw';
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const USER_AGENT = 'murakebe-canary/1';

function embeddedUpdatePublicKey() {
  const file = join(REPO_ROOT, 'packages/shared/src/update.ts');
  if (!existsSync(file)) throw new Error(`Cannot read ${file}`);
  const match = readFileSync(file, 'utf8').match(
    /UPDATE_PUBLIC_KEY_BASE64\s*=\s*'([A-Za-z0-9+/=]+)'/,
  );
  if (!match)
    throw new Error('UPDATE_PUBLIC_KEY_BASE64 is missing from packages/shared/src/update.ts');
  return match[1];
}

function verifyEd25519(bytes, signatureBase64, publicKeyBase64) {
  try {
    const signature = Buffer.from(String(signatureBase64).replace(/\s+/g, ''), 'base64');
    if (signature.length !== 64) return false;
    const raw = Buffer.from(publicKeyBase64, 'base64');
    if (raw.length !== 32) return false;
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, raw]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, bytes, key, signature);
  } catch {
    return false;
  }
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}

async function waitForHealth(baseUrl, logPath, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no response';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(3_000),
      });
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  }
  let logTail = '';
  try {
    logTail = readFileSync(logPath, 'utf8').trim().split('\n').slice(-15).join('\n');
  } catch {
    // ignore
  }
  throw new Error(`server did not become healthy (${lastError})\n${logTail}`);
}

async function http(url, { timeoutMs = 30_000, headers = {} } = {}) {
  const started = Date.now();
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, ...headers },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    status: response.status,
    ok: response.ok,
    headers: response.headers,
    buffer,
    text: buffer.toString('utf8'),
    ms: Date.now() - started,
  };
}

async function rangeProbe(url, timeoutMs = 30_000) {
  const started = Date.now();
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, Range: 'bytes=0-2047' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok && response.status !== 206) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`HTTP ${response.status}`);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('empty response body');
  let received = 0;
  while (received < 2048) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) received += value.length;
  }
  await reader.cancel().catch(() => undefined);
  if (received <= 0) throw new Error('media response was empty');
  return {
    status: response.status,
    bytes: received,
    contentType: response.headers.get('content-type'),
    contentRange: response.headers.get('content-range'),
    ms: Date.now() - started,
  };
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label} is not valid JSON`);
  }
}

function absoluteApiUrl(baseUrl, value, label) {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`${label} is missing`);
  const resolved = new URL(value, `${baseUrl}/`);
  if (resolved.origin !== new URL(baseUrl).origin) {
    throw new Error(`${label} points to another origin: ${resolved.origin}`);
  }
  return resolved.toString();
}

function decodeXmlEntities(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");
}

async function verifyUpdateManifests(updateBase) {
  const publicKey = embeddedUpdatePublicKey();
  const base = updateBase.replace(/\/+$/, '');
  const expectedChannel = /\/beta$/i.test(base) ? 'beta' : 'stable';
  const details = [];

  const fetchSigned = async (name) => {
    const manifestUrl = `${base}/${name}`;
    const [manifest, signature] = await Promise.all([
      http(manifestUrl, { timeoutMs: 20_000 }),
      http(`${manifestUrl}.sig`, { timeoutMs: 20_000 }),
    ]);
    if (manifest.status !== 200) throw new Error(`${manifestUrl} -> HTTP ${manifest.status}`);
    if (signature.status !== 200) throw new Error(`${manifestUrl}.sig -> HTTP ${signature.status}`);
    if (!verifyEd25519(manifest.buffer, signature.text, publicKey)) {
      throw new Error(`${name} signature verification failed`);
    }
    return parseJson(manifest.text, name);
  };

  const latest = await fetchSigned('latest.json');
  if (latest.schema !== 1) throw new Error('latest.json schema is not 1');
  if (latest.channel !== expectedChannel) throw new Error('latest.json channel mismatch');
  if (!VERSION_PATTERN.test(String(latest.version)))
    throw new Error('latest.json has invalid version');
  if (typeof latest.notes?.tr !== 'string' || typeof latest.notes?.en !== 'string') {
    throw new Error('latest.json is missing TR/EN notes');
  }
  if (!latest.platforms || typeof latest.platforms !== 'object') {
    throw new Error('latest.json has no platforms object');
  }
  for (const [platform, asset] of Object.entries(latest.platforms)) {
    if (!String(asset?.url).startsWith('https://')) {
      throw new Error(`latest.json ${platform} asset url is not https`);
    }
    if (!Number.isInteger(asset?.size) || asset.size <= 0) {
      throw new Error(`latest.json ${platform} asset size is invalid`);
    }
    if (!SHA256_PATTERN.test(String(asset?.sha256))) {
      throw new Error(`latest.json ${platform} asset sha256 is invalid`);
    }
  }
  details.push(
    `latest ${latest.version} (${Object.keys(latest.platforms).join(', ') || 'no assets'})`,
  );

  const bundle = await fetchSigned('bundle.json');
  if (bundle.schema !== 1) throw new Error('bundle.json schema is not 1');
  if (bundle.channel !== expectedChannel) throw new Error('bundle.json channel mismatch');
  if (!Number.isInteger(bundle.bundleVersion) || bundle.bundleVersion <= 0) {
    throw new Error('bundle.json has invalid bundleVersion');
  }
  if (!Number.isInteger(bundle.size) || bundle.size <= 0)
    throw new Error('bundle.json has invalid size');
  if (!SHA256_PATTERN.test(String(bundle.sha256)))
    throw new Error('bundle.json has invalid sha256');
  if (typeof bundle.url !== 'string' || bundle.url.length === 0) {
    throw new Error('bundle.json has no url');
  }
  const zipUrl = new URL(bundle.url, `${base}/bundle.json`);
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(zipUrl.hostname);
  if (zipUrl.protocol !== 'https:' && !(zipUrl.protocol === 'http:' && loopback)) {
    throw new Error('bundle.json url must use https');
  }
  const zip = await http(zipUrl.toString(), { timeoutMs: 60_000 });
  if (zip.status !== 200) throw new Error(`bundle zip -> HTTP ${zip.status}`);
  if (zip.buffer.length !== bundle.size) {
    throw new Error(`bundle zip size mismatch (${zip.buffer.length} != ${bundle.size})`);
  }
  const digest = createHash('sha256').update(zip.buffer).digest('hex');
  if (digest !== String(bundle.sha256).toLowerCase()) {
    throw new Error('bundle zip sha256 mismatch');
  }
  details.push(`bundle v${bundle.bundleVersion} (${zip.buffer.length} bytes)`);
  return details.join(', ');
}

async function runChecks({ baseUrl, query, videoId, updateBase, results }) {
  const check = async (name, fn) => {
    const started = Date.now();
    try {
      const detail = await fn();
      const ms = Date.now() - started;
      results.push({ name, ok: true, detail, ms });
      console.log(`ok   ${name}${detail ? ` — ${detail}` : ''} (${ms} ms)`);
      return detail;
    } catch (error) {
      const ms = Date.now() - started;
      const message = error instanceof Error ? error.message : String(error);
      results.push({ name, ok: false, error: message, ms });
      console.error(`FAIL ${name}: ${message}`);
      return null;
    }
  };

  const health = await check('health', async () => {
    const response = await http(`${baseUrl}/api/health`, { timeoutMs: 15_000 });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    const body = parseJson(response.text, '/api/health');
    if (body.ok !== true) throw new Error('ok is not true');
    if (typeof body.version !== 'string' || body.version.length === 0) {
      throw new Error('version is missing');
    }
    return `version ${body.version}, yt-dlp ${body.ytDlp ?? 'not found'}`;
  });
  if (!health) return;

  await check('web shell', async () => {
    const response = await http(`${baseUrl}/`, { timeoutMs: 15_000 });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    if (!/id=["']root["']/.test(response.text)) throw new Error('index.html has no #root');
    return `${response.buffer.length} bytes`;
  });

  await check('search', async () => {
    const url = `${baseUrl}/api/search?q=${encodeURIComponent(query)}&lang=en`;
    const response = await http(url, { timeoutMs: 45_000 });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    const body = parseJson(response.text, '/api/search');
    if (!Array.isArray(body.results) || body.results.length === 0) {
      throw new Error('no search results');
    }
    const first = body.results[0];
    if (typeof first.id !== 'string' || typeof first.title !== 'string') {
      throw new Error('search result is missing id/title');
    }
    return `${body.results.length} results, first ${first.id}`;
  });

  await check('metadata', async () => {
    const url = `${baseUrl}/api/video/${encodeURIComponent(videoId)}?lang=en`;
    const response = await http(url, { timeoutMs: 45_000 });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    const body = parseJson(response.text, '/api/video');
    if (body.id !== videoId) throw new Error(`unexpected video id ${body.id}`);
    if (typeof body.title !== 'string' || body.title.trim().length === 0) {
      throw new Error('title is missing');
    }
    if (typeof body.channel?.name !== 'string' || body.channel.name.trim().length === 0) {
      throw new Error('channel name is missing');
    }
    if (typeof body.durationSeconds !== 'number' || body.durationSeconds <= 0) {
      throw new Error('durationSeconds is missing');
    }
    return `${body.title.slice(0, 60)} — ${body.channel.name}`;
  });

  let stream = null;
  await check('stream info', async () => {
    const url = `${baseUrl}/api/stream/${encodeURIComponent(videoId)}?lang=en`;
    const response = await http(url, { timeoutMs: 60_000 });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    const body = parseJson(response.text, '/api/stream');
    if (body.mode !== 'dash' && body.mode !== 'progressive') {
      throw new Error(`unexpected mode ${body.mode}`);
    }
    if (body.mode === 'dash') {
      if (typeof body.manifestUrl !== 'string' || typeof body.audioUrl !== 'string') {
        throw new Error('dash stream is missing manifestUrl/audioUrl');
      }
      stream = body;
      return (
        `dash, ${Array.isArray(body.qualities) ? body.qualities.length : 0} qualities, ` +
        `${Array.isArray(body.audioTracks) ? body.audioTracks.length : 0} audio tracks`
      );
    }
    if (typeof body.url !== 'string' || body.url.length === 0) {
      throw new Error('progressive stream is missing url');
    }
    stream = body;
    return `progressive, ${body.height ?? '?'}p, ${body.mimeType ?? 'unknown type'}`;
  });
  if (!stream) return;

  let videoUrl = null;
  await check('manifest', async () => {
    if (stream.mode !== 'dash') return 'skipped (progressive stream)';
    const manifestUrl = absoluteApiUrl(baseUrl, stream.manifestUrl, 'manifestUrl');
    const response = await http(manifestUrl, { timeoutMs: 60_000 });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    const type = response.headers.get('content-type') ?? '';
    if (!type.includes('dash+xml')) throw new Error(`unexpected content-type ${type}`);
    if (!response.text.includes('<MPD') || !response.text.includes('<Representation')) {
      throw new Error('MPD has no Representation');
    }
    const baseUrlMatch = response.text.match(/<BaseURL>([^<]+)<\/BaseURL>/);
    if (!baseUrlMatch) throw new Error('MPD has no BaseURL');
    videoUrl = absoluteApiUrl(baseUrl, decodeXmlEntities(baseUrlMatch[1]), 'MPD BaseURL');
    return `${response.buffer.length} bytes`;
  });

  if (stream.mode === 'progressive') {
    videoUrl = absoluteApiUrl(baseUrl, stream.url, 'progressive url');
  } else if (!videoUrl) {
    // Manifest failed; still try the audio probe below.
  }

  await check('video media range', async () => {
    if (!videoUrl) throw new Error('no video media URL available');
    const probe = await rangeProbe(videoUrl);
    return (
      `HTTP ${probe.status}, ${probe.bytes} bytes, ${probe.contentType ?? 'unknown type'}` +
      `${probe.contentRange ? `, ${probe.contentRange}` : ''}`
    );
  });

  await check('audio media range', async () => {
    const audioUrl =
      typeof stream.audioUrl === 'string' && stream.audioUrl.length > 0
        ? absoluteApiUrl(baseUrl, stream.audioUrl, 'audioUrl')
        : null;
    if (!audioUrl) {
      if (stream.mode === 'progressive' && videoUrl) {
        return 'same progressive stream as video';
      }
      throw new Error('audioUrl is missing');
    }
    const probe = await rangeProbe(audioUrl);
    return `HTTP ${probe.status}, ${probe.bytes} bytes, ${probe.contentType ?? 'unknown type'}`;
  });

  if (updateBase) {
    await check('update manifests', async () => verifyUpdateManifests(updateBase));
  }
}

async function sendWebhook(webhookUrl, payload) {
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    console.log(`webhook -> HTTP ${response.status}`);
  } catch (error) {
    console.error(`webhook failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function runCanary({
  baseUrl,
  query = DEFAULT_QUERY,
  videoId = DEFAULT_VIDEO,
  updateBase = process.env.CANARY_UPDATE_BASE_URL || '',
  webhookUrl = process.env.CANARY_WEBHOOK_URL || '',
  summaryPath = process.env.CANARY_SUMMARY_PATH || '',
} = {}) {
  const results = [];
  let server = null;
  let logPath = '';
  let target = baseUrl || process.env.CANARY_BASE_URL || '';

  if (!target) {
    const port = await freePort();
    target = `http://127.0.0.1:${port}`;
    logPath = join(process.env.TMPDIR || '/tmp', `murakebe-canary-${process.pid}.log`);
    const logFd = openSync(logPath, 'w');
    const tsx = join(REPO_ROOT, 'apps/server/node_modules/.bin/tsx');
    if (!existsSync(tsx)) {
      closeSync(logFd);
      throw new Error(`Server runner not found: ${tsx} (run pnpm install)`);
    }
    server = spawn(tsx, ['apps/server/src/index.ts'], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        LOG_LEVEL: process.env.CANARY_LOG_LEVEL ?? 'warn',
      },
      stdio: ['ignore', logFd, logFd],
    });
    closeSync(logFd);
    console.log(`canary server on ${target} (log: ${logPath})`);
    try {
      await waitForHealth(target, logPath);
    } catch (error) {
      server.kill('SIGTERM');
      server = null;
      const message = error instanceof Error ? error.message : String(error);
      results.push({ name: 'boot', ok: false, error: message, ms: 0 });
      console.error(`FAIL boot: ${message}`);
      await finish(results, { target, query, videoId, updateBase, webhookUrl, summaryPath });
      return false;
    }
  } else {
    console.log(`canary target ${target}`);
  }

  try {
    await runChecks({ baseUrl: target, query, videoId, updateBase, results });
  } finally {
    if (server) {
      server.kill('SIGTERM');
      await new Promise((resolveExit) => {
        const timer = setTimeout(() => {
          server?.kill('SIGKILL');
          resolveExit();
        }, 3000);
        server?.once('exit', () => {
          clearTimeout(timer);
          resolveExit();
        });
      });
    }
  }

  return finish(results, { target, query, videoId, updateBase, webhookUrl, summaryPath });
}

async function finish(results, { target, query, videoId, updateBase, webhookUrl, summaryPath }) {
  const failures = results.filter((result) => !result.ok);
  const passed = failures.length === 0 && results.length > 0;
  const summary = {
    ok: passed,
    checkedAt: new Date().toISOString(),
    target,
    query,
    videoId,
    updateBase: updateBase || null,
    checks: results,
  };

  if (summaryPath) {
    try {
      mkdirSync(dirname(resolve(summaryPath)), { recursive: true });
      writeFileSync(resolve(summaryPath), `${JSON.stringify(summary, null, 2)}\n`);
    } catch (error) {
      console.error(
        `could not write summary: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (passed) {
    console.log(`CANARY OK (${results.length} checks)`);
    return true;
  }

  console.error(`CANARY FAILED (${failures.length}/${results.length} checks failed)`);
  if (webhookUrl) {
    const lines = failures.map((failure) => `- ${failure.name}: ${failure.error ?? 'failed'}`);
    const message = `Murakebe canary failed on ${target}\n${lines.join('\n')}`;
    await sendWebhook(webhookUrl, {
      content: message,
      text: message,
      failures: failures.map((failure) => ({ name: failure.name, error: failure.error })),
      target,
      checkedAt: summary.checkedAt,
    });
  }
  return false;
}

const invokedDirectly =
  process.argv[1] != null && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      'base-url': { type: 'string' },
      query: { type: 'string' },
      video: { type: 'string' },
      'update-base': { type: 'string' },
      summary: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(
      'Usage: node scripts/canary.mjs [--base-url URL] [--query Q] [--video ID] ' +
        '[--update-base URL] [--summary PATH]',
    );
    process.exitCode = 0;
  } else {
    runCanary({
      baseUrl: values['base-url'],
      query: values.query,
      videoId: values.video,
      updateBase: values['update-base'] ?? process.env.CANARY_UPDATE_BASE_URL ?? '',
      summaryPath: values.summary ?? process.env.CANARY_SUMMARY_PATH ?? '',
    })
      .then((ok) => {
        process.exitCode = ok ? 0 : 1;
      })
      .catch((error) => {
        console.error(`canary: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      });
  }
}
