/**
 * Google Identity Services ID-token verification using Web Crypto.
 * No external JWT dependency: fetch Google's JWKS, verify RS256, then check
 * issuer, audience, expiry and email verification.
 */

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const MAX_CREDENTIAL_LENGTH = 16_000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

let cachedJwks = { keys: null, expiresAt: 0 };

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

function decodeSegment(segment) {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new AuthError('bad_token', 'Malformed token.');
  const padded =
    segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new AuthError('bad_token', 'Malformed token.');
  }
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  try {
    return new TextDecoder().decode(bytes);
  } catch {
    throw new AuthError('bad_token', 'Malformed token.');
  }
}

function decodeJsonSegment(segment) {
  const text = decodeSegment(segment);
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new AuthError('bad_token', 'Malformed token.');
  }
}

function base64UrlToBytes(segment) {
  const padded =
    segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function resetGoogleJwksCache() {
  cachedJwks = { keys: null, expiresAt: 0 };
}

export async function fetchGoogleJwks({ force = false, fetchImpl = fetch, now = Date.now() } = {}) {
  if (!force && cachedJwks.keys && cachedJwks.expiresAt > now) return cachedJwks;
  const response = await fetchImpl(GOOGLE_CERTS_URL, {
    headers: { accept: 'application/json' },
    cf: { cacheTtl: 1800, cacheEverything: true },
  });
  if (!response.ok) throw new AuthError('jwks_unavailable', 'Google keys unavailable.');
  const body = await response.json();
  if (!body || !Array.isArray(body.keys)) {
    throw new AuthError('jwks_unavailable', 'Google keys unavailable.');
  }
  const maxAge = /max-age=(\d+)/i.exec(response.headers.get('cache-control') ?? '');
  const ttlSeconds = Math.min(3600, Math.max(300, Number(maxAge?.[1] ?? 1800)));
  cachedJwks = { keys: body.keys, expiresAt: now + ttlSeconds * 1000 };
  return cachedJwks;
}

/**
 * Verify a Google ID token against a JWKS snapshot. Exported separately so
 * tests can sign tokens with a local RSA key and never touch the network.
 */
export async function verifyGoogleJwt(credential, { clientId, jwks, now = Date.now() }) {
  if (typeof credential !== 'string' || credential.length === 0) {
    throw new AuthError('missing_credential', 'Missing Google credential.');
  }
  if (credential.length > MAX_CREDENTIAL_LENGTH) {
    throw new AuthError('bad_token', 'Token too large.');
  }
  if (typeof clientId !== 'string' || clientId.length === 0) {
    throw new AuthError('not_configured', 'Google sign-in is not configured.');
  }

  const parts = credential.split('.');
  if (parts.length !== 3) throw new AuthError('bad_token', 'Malformed token.');
  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodeJsonSegment(headerPart);
  const payload = decodeJsonSegment(payloadPart);

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new AuthError('bad_token', 'Unsupported token algorithm.');
  }
  const candidates = Array.isArray(jwks?.keys) ? jwks.keys : [];
  const jwk = candidates.find(
    (key) =>
      key &&
      key.kid === header.kid &&
      key.kty === 'RSA' &&
      (key.use === undefined || key.use === 'sig') &&
      (key.alg === undefined || key.alg === 'RS256'),
  );
  if (!jwk) throw new AuthError('unknown_key', 'Unknown signing key.');

  let key;
  try {
    key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      base64UrlToBytes(signaturePart),
      new TextEncoder().encode(`${headerPart}.${payloadPart}`),
    );
    if (!valid) throw new AuthError('bad_signature', 'Invalid token signature.');
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError('bad_token', 'Malformed token.');
  }

  if (!GOOGLE_ISSUERS.has(payload.iss)) throw new AuthError('bad_issuer', 'Wrong token issuer.');
  const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audience.includes(clientId)) throw new AuthError('bad_audience', 'Wrong token audience.');
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) {
    throw new AuthError('expired', 'Token expired.');
  }
  if (typeof payload.iat === 'number' && payload.iat * 1000 > now + CLOCK_SKEW_MS) {
    throw new AuthError('bad_token', 'Token issued in the future.');
  }
  if (payload.email_verified !== true && payload.email_verified !== 'true') {
    throw new AuthError('email_unverified', 'Google email is not verified.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new AuthError('bad_token', 'Missing Google subject.');
  }
  if (typeof payload.email !== 'string' || payload.email.length === 0) {
    throw new AuthError('bad_token', 'Missing email.');
  }

  return {
    sub: payload.sub,
    email: payload.email,
    name: typeof payload.name === 'string' && payload.name.length > 0 ? payload.name : null,
    picture:
      typeof payload.picture === 'string' && payload.picture.length > 0 ? payload.picture : null,
  };
}

export async function verifyGoogleCredential(credential, env, deps = {}) {
  const now = deps.now ?? Date.now();
  let jwks = await fetchGoogleJwks({ ...deps, now });
  try {
    return await verifyGoogleJwt(credential, {
      clientId: env.GOOGLE_CLIENT_ID,
      jwks,
      now,
    });
  } catch (error) {
    if (!(error instanceof AuthError) || error.code !== 'unknown_key') throw error;
    jwks = await fetchGoogleJwks({ ...deps, force: true, now });
    return verifyGoogleJwt(credential, { clientId: env.GOOGLE_CLIENT_ID, jwks, now });
  }
}
