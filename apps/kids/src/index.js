import protectedList from '@murakebe/shared/blocking/protected.json' with { type: 'json' };

import { AuthError, verifyGoogleCredential } from './auth.js';
import {
  generatePairingCode,
  hmacHex,
  isSameOrigin,
  MAX_BODY_BYTES,
  MAX_PAIRING_ATTEMPTS,
  normalizePairingCode,
  PAIRING_TTL_MS,
  pairingUri,
  parseStoredChannels,
  parseStoredRules,
  randomToken,
  SESSION_TTL_MS,
  sanitizeDeviceName,
  sanitizeFamilyName,
  sha256Hex,
  validateChannels,
  validateDeviceId,
  validateRules,
} from './logic.js';

const SESSION_COOKIE = 'mk_parent';
const PROTECTED_TERMS = protectedList.terms;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, x-murakebe-device-id, x-murakebe-device-token',
  'access-control-max-age': '86400',
};

const API_SECURITY = {
  'cache-control': 'no-store',
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
};

class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...API_SECURITY, ...CORS, ...extraHeaders },
  });
}

function fail(status, code, message, extra = {}) {
  return json({ error: code, message, ...extra }, status);
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new HttpError(413, 'body_too_large', 'Request body is too large.');
  }
  if (text.trim().length === 0) return {};
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'bad_json', 'Request body is not valid JSON.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'bad_body', 'Request body must be an object.');
  }
  return parsed;
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) cookies[name] = value;
  }
  return cookies;
}

function sessionCookie(token, url, maxAgeSeconds) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

function familyView(row) {
  return {
    id: row.id,
    name: row.name,
    rules: parseStoredRules(row.rules_json),
    channels: parseStoredChannels(row.channels_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function loadFamily(env, ownerSub) {
  const row = await env.DB.prepare('SELECT * FROM families WHERE owner_sub = ?')
    .bind(ownerSub)
    .first();
  return row ? familyView(row) : null;
}

async function loadDevices(env, familyId) {
  const result = await env.DB.prepare(
    'SELECT id, device_id, name, created_at, last_seen_at FROM devices ' +
      'WHERE family_id = ? AND revoked_at IS NULL ORDER BY created_at DESC',
  )
    .bind(familyId)
    .all();
  return (result.results ?? []).map((row) => ({
    id: row.id,
    deviceId: row.device_id,
    name: row.name,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at ?? null,
  }));
}

async function loadFamilyWithDevices(env, ownerSub) {
  const family = await loadFamily(env, ownerSub);
  if (!family) return null;
  return { ...family, devices: await loadDevices(env, family.id) };
}

async function currentSession(request, env, now) {
  const token = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT s.user_sub, s.expires_at, u.email, u.name, u.picture ' +
      'FROM sessions s JOIN users u ON u.sub = s.user_sub WHERE s.token_hash = ?',
  )
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (row.expires_at <= now) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return {
    tokenHash,
    user: {
      sub: row.user_sub,
      email: row.email,
      name: row.name ?? null,
      picture: row.picture ?? null,
    },
  };
}

async function requireParent(request, env, url, now) {
  const session = await currentSession(request, env, now);
  if (!session) throw new HttpError(401, 'unauthorized', 'Sign in required.');
  if (request.method !== 'GET' && request.method !== 'HEAD' && !isSameOrigin(request, url)) {
    throw new HttpError(403, 'bad_origin', 'Request origin is not allowed.');
  }
  return session;
}

async function handleGoogleSignIn(request, env, url, now) {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.');
  if (!env.GOOGLE_CLIENT_ID) {
    throw new HttpError(503, 'not_configured', 'Google sign-in is not configured.');
  }
  if (!isSameOrigin(request, url)) {
    throw new HttpError(403, 'bad_origin', 'Request origin is not allowed.');
  }
  const body = await readJson(request);
  const identity = await verifyGoogleCredential(body.credential, env);
  await env.DB.prepare(
    'INSERT INTO users (sub, email, name, picture, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(sub) DO UPDATE SET email = excluded.email, name = excluded.name, ' +
      'picture = excluded.picture, updated_at = excluded.updated_at',
  )
    .bind(identity.sub, identity.email, identity.name, identity.picture, now, now)
    .run();

  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare(
      'INSERT INTO sessions (token_hash, user_sub, expires_at, created_at) VALUES (?, ?, ?, ?)',
    ).bind(tokenHash, identity.sub, now + SESSION_TTL_MS, now),
  ]);

  const family = await loadFamily(env, identity.sub);
  return json(
    {
      user: identity,
      family: family ? { id: family.id, name: family.name, updatedAt: family.updatedAt } : null,
    },
    200,
    { 'set-cookie': sessionCookie(token, url, Math.floor(SESSION_TTL_MS / 1000)) },
  );
}

async function handleLogout(request, env, url) {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.');
  if (!isSameOrigin(request, url)) {
    throw new HttpError(403, 'bad_origin', 'Request origin is not allowed.');
  }
  const token = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(await sha256Hex(token))
      .run();
  }
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', url, 0) });
}

async function handleMe(request, env, now) {
  if (request.method !== 'GET') throw new HttpError(405, 'method_not_allowed', 'Use GET.');
  const session = await currentSession(request, env, now);
  if (!session) return json({ user: null, family: null });
  const family = await loadFamily(env, session.user.sub);
  return json({
    user: session.user,
    family: family ? { id: family.id, name: family.name, updatedAt: family.updatedAt } : null,
  });
}

async function handleGetFamily(request, env, url, now) {
  if (request.method !== 'GET') throw new HttpError(405, 'method_not_allowed', 'Use GET.');
  const session = await requireParent(request, env, url, now);
  return json({ family: await loadFamilyWithDevices(env, session.user.sub) });
}

async function handleCreateFamily(request, env, url, now) {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.');
  const session = await requireParent(request, env, url, now);
  const existing = await loadFamily(env, session.user.sub);
  if (existing) throw new HttpError(409, 'family_exists', 'A family already exists.');
  const body = await readJson(request);
  const name = sanitizeFamilyName(body.name);
  if (!name) throw new HttpError(400, 'family_name_required', 'Family name is required.');
  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO families (id, owner_sub, name, rules_json, channels_json, created_at, updated_at) ' +
      "VALUES (?, ?, ?, '[]', '[]', ?, ?)",
  )
    .bind(id, session.user.sub, name, now, now)
    .run();
  return json({ family: await loadFamilyWithDevices(env, session.user.sub) }, 201);
}

async function handleUpdateFamily(request, env, url, now) {
  if (request.method !== 'PUT') throw new HttpError(405, 'method_not_allowed', 'Use PUT.');
  const session = await requireParent(request, env, url, now);
  const existing = await loadFamily(env, session.user.sub);
  if (!existing) throw new HttpError(404, 'family_missing', 'Create a family first.');
  const body = await readJson(request);

  let name = existing.name;
  if (body.name !== undefined) {
    const cleaned = sanitizeFamilyName(body.name);
    if (!cleaned) throw new HttpError(400, 'family_name_required', 'Family name is required.');
    name = cleaned;
  }

  let rules = existing.rules;
  if (body.rules !== undefined) {
    const checked = validateRules(body.rules, PROTECTED_TERMS);
    if (!checked.ok) {
      throw new HttpError(400, checked.error, checked.message, {
        ...(checked.protectedTerm !== undefined ? { protectedTerm: checked.protectedTerm } : {}),
        ...(checked.index !== undefined ? { index: checked.index } : {}),
      });
    }
    rules = checked.rules;
  }

  let channels = existing.channels;
  if (body.channels !== undefined) {
    const checked = validateChannels(body.channels);
    if (!checked.ok) {
      throw new HttpError(400, checked.error, checked.message, {
        ...(checked.index !== undefined ? { index: checked.index } : {}),
      });
    }
    channels = checked.channels;
  }

  await env.DB.prepare(
    'UPDATE families SET name = ?, rules_json = ?, channels_json = ?, updated_at = ? WHERE id = ?',
  )
    .bind(name, JSON.stringify(rules), JSON.stringify(channels), now, existing.id)
    .run();
  return json({ family: await loadFamilyWithDevices(env, session.user.sub) });
}

async function handleCreatePairing(request, env, url, now) {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.');
  const session = await requireParent(request, env, url, now);
  if (!env.PAIRING_SECRET) {
    throw new HttpError(503, 'not_configured', 'Pairing is not configured.');
  }
  const family = await loadFamily(env, session.user.sub);
  if (!family) throw new HttpError(404, 'family_missing', 'Create a family first.');

  const code = generatePairingCode();
  const codeHash = await hmacHex(env.PAIRING_SECRET, code);
  const expiresAt = now + PAIRING_TTL_MS;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pairing_codes WHERE family_id = ?').bind(family.id),
    env.DB.prepare(
      'INSERT INTO pairing_codes (code_hash, family_id, created_by, expires_at, attempts) ' +
        'VALUES (?, ?, ?, ?, 0)',
    ).bind(codeHash, family.id, session.user.sub, expiresAt),
  ]);
  return json({ code, expiresAt, uri: pairingUri(code) }, 201);
}

async function handlePair(request, env, now) {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.');
  if (!env.PAIRING_SECRET) {
    throw new HttpError(503, 'not_configured', 'Pairing is not configured.');
  }
  const body = await readJson(request);
  const code = normalizePairingCode(body.code);
  if (!code) throw new HttpError(400, 'invalid_code', 'Pairing code is not valid.');
  const deviceId = validateDeviceId(body.deviceId);
  if (!deviceId) throw new HttpError(400, 'invalid_device_id', 'Invalid device id.');
  const deviceName = sanitizeDeviceName(body.deviceName);

  const codeHash = await hmacHex(env.PAIRING_SECRET, code);
  const row = await env.DB.prepare(
    'SELECT pc.code_hash, pc.family_id, pc.expires_at, pc.used_at, pc.attempts, ' +
      'f.name AS family_name, f.rules_json, f.channels_json, f.updated_at ' +
      'FROM pairing_codes pc JOIN families f ON f.id = pc.family_id WHERE pc.code_hash = ?',
  )
    .bind(codeHash)
    .first();
  if (!row) throw new HttpError(404, 'invalid_code', 'Pairing code is not valid.');
  if (row.used_at != null) throw new HttpError(410, 'code_used', 'Pairing code was already used.');
  if (row.expires_at <= now) throw new HttpError(410, 'code_expired', 'Pairing code expired.');
  if (row.attempts >= MAX_PAIRING_ATTEMPTS) {
    throw new HttpError(429, 'too_many_attempts', 'Too many pairing attempts.');
  }

  const consumed = await env.DB.prepare(
    'UPDATE pairing_codes SET used_at = ?, attempts = attempts + 1 ' +
      'WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?',
  )
    .bind(now, codeHash, now)
    .run();
  if ((consumed.meta?.changes ?? 0) !== 1) {
    throw new HttpError(409, 'code_used', 'Pairing code was already used.');
  }

  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare(
    'INSERT INTO devices (id, family_id, device_id, name, token_hash, created_at, last_seen_at, revoked_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, NULL) ' +
      'ON CONFLICT(family_id, device_id) DO UPDATE SET name = excluded.name, ' +
      'token_hash = excluded.token_hash, last_seen_at = excluded.last_seen_at, revoked_at = NULL',
  )
    .bind(crypto.randomUUID(), row.family_id, deviceId, deviceName, tokenHash, now, now)
    .run();
  const device = await env.DB.prepare(
    'SELECT id, name, device_id FROM devices WHERE family_id = ? AND device_id = ?',
  )
    .bind(row.family_id, deviceId)
    .first();

  return json({
    token,
    device: { id: device.id, name: device.name, deviceId: device.device_id },
    family: { id: row.family_id, name: row.family_name, updatedAt: row.updated_at },
    rules: parseStoredRules(row.rules_json),
    channels: parseStoredChannels(row.channels_json),
  });
}

async function handleDeviceConfig(request, env, now) {
  if (request.method !== 'GET') throw new HttpError(405, 'method_not_allowed', 'Use GET.');
  const deviceId = validateDeviceId(request.headers.get('x-murakebe-device-id'));
  const token = request.headers.get('x-murakebe-device-token');
  if (!deviceId || !token || token.length > 512) {
    throw new HttpError(401, 'device_unauthorized', 'Device is not paired.');
  }
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT d.id, d.device_id, d.name, d.revoked_at, d.family_id, d.last_seen_at, ' +
      'f.name AS family_name, f.rules_json, f.channels_json, f.updated_at ' +
      'FROM devices d JOIN families f ON f.id = d.family_id WHERE d.token_hash = ?',
  )
    .bind(tokenHash)
    .first();
  if (!row || row.revoked_at != null || row.device_id !== deviceId) {
    throw new HttpError(401, 'device_unauthorized', 'Device is not paired.');
  }
  if (row.last_seen_at == null || row.last_seen_at < now - 5 * 60 * 1000) {
    await env.DB.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?')
      .bind(now, row.id)
      .run();
  }
  return json({
    device: { id: row.id, name: row.name, deviceId: row.device_id },
    family: { id: row.family_id, name: row.family_name, updatedAt: row.updated_at },
    rules: parseStoredRules(row.rules_json),
    channels: parseStoredChannels(row.channels_json),
  });
}

async function handleRevokeDevice(request, env, url, now, deviceRowId) {
  if (request.method !== 'DELETE') throw new HttpError(405, 'method_not_allowed', 'Use DELETE.');
  const session = await requireParent(request, env, url, now);
  const family = await loadFamily(env, session.user.sub);
  if (!family) throw new HttpError(404, 'family_missing', 'Create a family first.');
  const result = await env.DB.prepare(
    'UPDATE devices SET revoked_at = ? WHERE id = ? AND family_id = ? AND revoked_at IS NULL',
  )
    .bind(now, deviceRowId, family.id)
    .run();
  if ((result.meta?.changes ?? 0) !== 1) {
    throw new HttpError(404, 'device_missing', 'Device not found.');
  }
  return json({ ok: true });
}

async function routeApi(request, env, url, now) {
  const path = url.pathname;
  const method = request.method;

  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (path === '/api/health' && method === 'GET') {
    return json({
      ok: true,
      service: 'murakebe-kids',
      configured: Boolean(env.GOOGLE_CLIENT_ID && env.PAIRING_SECRET),
      database: Boolean(env.DB),
    });
  }
  if (path === '/api/client' && method === 'GET') {
    return json({ clientId: env.GOOGLE_CLIENT_ID || null });
  }
  if (path === '/api/auth/google') return handleGoogleSignIn(request, env, url, now);
  if (path === '/api/auth/logout') return handleLogout(request, env, url);
  if (path === '/api/me') return handleMe(request, env, now);
  if (path === '/api/family') {
    if (method === 'GET') return handleGetFamily(request, env, url, now);
    if (method === 'POST') return handleCreateFamily(request, env, url, now);
    if (method === 'PUT') return handleUpdateFamily(request, env, url, now);
    throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
  }
  if (path === '/api/family/pairing') return handleCreatePairing(request, env, url, now);
  if (path === '/api/pair') return handlePair(request, env, now);
  if (path === '/api/device/config') return handleDeviceConfig(request, env, now);

  const deviceMatch = /^\/api\/devices\/([A-Za-z0-9-]{8,64})$/.exec(path);
  if (deviceMatch) return handleRevokeDevice(request, env, url, now, deviceMatch[1]);

  throw new HttpError(404, 'not_found', 'Not found.');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const now = Date.now();

    if (url.pathname.startsWith('/api/')) {
      try {
        return await routeApi(request, env, url, now);
      } catch (error) {
        if (error instanceof HttpError) {
          return fail(error.status, error.code, error.message, error.extra);
        }
        if (error instanceof AuthError) {
          const status =
            error.code === 'not_configured' || error.code === 'jwks_unavailable' ? 503 : 401;
          return fail(status, error.code, error.message);
        }
        console.error('kids worker error', error?.name ?? 'Error', error?.message ?? '');
        return fail(500, 'server_error', 'Something went wrong.');
      }
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  },
};
