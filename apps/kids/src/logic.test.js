import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { AuthError, verifyGoogleJwt } from './auth.js';
import {
  generatePairingCode,
  isSameOrigin,
  normalizePairingCode,
  PAIRING_CODE_ALPHABET,
  PAIRING_CODE_LENGTH,
  pairingUri,
  parseStoredChannels,
  parseStoredRules,
  randomToken,
  sanitizeDeviceName,
  sanitizeFamilyName,
  validateChannels,
  validateDeviceId,
  validateRules,
} from './logic.js';

const protectedList = JSON.parse(
  readFileSync(
    new URL('../../../packages/shared/blocking/protected.json', import.meta.url),
    'utf8',
  ),
);

test('validates ordinary rules and ignores empty lines', () => {
  const result = validateRules(['minecraft', '', '  BoraLo  ', 'minecraft'], protectedList.terms);
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error('rules');
  assert.deepEqual(result.rules, ['minecraft', 'BoraLo']);
});

test('refuses protected terms in every spelling', () => {
  for (const raw of ['namaz', 'NAMAZ', 'sabah namazı', '"ramazan programı"', 'ehlisünnet']) {
    const result = validateRules([raw], protectedList.terms);
    assert.equal(result.ok, false, raw);
    if (result.ok) throw new Error('protected accepted');
    assert.equal(result.error, 'rule_protected');
    assert.ok(result.protectedTerm);
  }
});

test('accepts person names and rejects malformed or oversized rules', () => {
  assert.equal(validateRules(['Mevlânâ'], protectedList.terms).ok, true);
  assert.equal(validateRules(['x'.repeat(201)], protectedList.terms).ok, false);
  assert.equal(validateRules('minecraft', protectedList.terms).ok, false);
  assert.equal(validateRules([42], protectedList.terms).ok, false);
  const tooMany = Array.from({ length: 201 }, (_, index) => `kelime${index}`);
  assert.equal(validateRules(tooMany, protectedList.terms).ok, false);
});

test('validates manual channel ids and names', () => {
  const result = validateChannels([
    { id: 'UCs2KeKTkPADsRCg_O0RIo_A', name: 'BoraLo Ailesi' },
    { id: 'UCs2KeKTkPADsRCg_O0RIo_A', name: 'duplicate' },
    { id: 'UClSRQHOTv8551MUhNrtah2A', name: '  ' },
  ]);
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error('channels');
  assert.deepEqual(result.channels, [
    { id: 'UCs2KeKTkPADsRCg_O0RIo_A', name: 'BoraLo Ailesi' },
    { id: 'UClSRQHOTv8551MUhNrtah2A', name: 'UClSRQHOTv8551MUhNrtah2A' },
  ]);
  assert.equal(validateChannels([{ id: 'short', name: 'bad' }]).ok, false);
  assert.equal(validateChannels('UCs2KeKTkPADsRCg_O0RIo_A').ok, false);
});

test('round-trips stored JSON safely', () => {
  assert.deepEqual(parseStoredRules('["minecraft", 7, "BoraLo"]'), ['minecraft', 'BoraLo']);
  assert.deepEqual(parseStoredRules('not json'), []);
  assert.deepEqual(parseStoredChannels('[{"id":"short"}]'), []);
  assert.deepEqual(parseStoredChannels('[{"id":"UCs2KeKTkPADsRCg_O0RIo_A","name":"Aile"}]'), [
    { id: 'UCs2KeKTkPADsRCg_O0RIo_A', name: 'Aile' },
  ]);
});

test('generates and normalises pairing codes', () => {
  for (let index = 0; index < 30; index += 1) {
    const code = generatePairingCode();
    assert.equal(code.length, PAIRING_CODE_LENGTH);
    assert.match(code, new RegExp(`^[${PAIRING_CODE_ALPHABET}]+$`));
    assert.equal(normalizePairingCode(code.toLowerCase()), code);
  }
  assert.equal(normalizePairingCode('abcd-efgh'), 'ABCDEFGH');
  assert.equal(normalizePairingCode('ABCD EFGH'), 'ABCDEFGH');
  assert.equal(normalizePairingCode('ABCDEFG0'), null);
  assert.equal(normalizePairingCode('123'), null);
  assert.equal(pairingUri('ABCDEFGH'), 'murakebe-kids://pair?code=ABCDEFGH');
});

test('sanitises names and device ids', () => {
  assert.equal(sanitizeFamilyName('  Aile   Odası  '), 'Aile Odası');
  assert.equal(sanitizeFamilyName('   '), null);
  assert.equal(sanitizeFamilyName(123), null);
  assert.equal(validateDeviceId('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKLMNOP');
  assert.equal(validateDeviceId('device-123456789'), 'device-123456789');
  assert.equal(validateDeviceId('short'), null);
  assert.equal(validateDeviceId(null), null);
  assert.equal(sanitizeDeviceName("  Ali'nin tableti  "), "Ali'nin tableti");
  assert.equal(sanitizeDeviceName(''), 'Kids device');
  assert.notEqual(randomToken(), randomToken());
});

test('only same-origin browser mutations pass', () => {
  const request = (origin) =>
    new Request('https://kids.example.workers.dev/api/family', {
      method: 'POST',
      headers: origin ? { origin } : {},
    });
  const url = new URL('https://kids.example.workers.dev/api/family');
  assert.equal(isSameOrigin(request(null), url), true);
  assert.equal(isSameOrigin(request('https://kids.example.workers.dev'), url), true);
  assert.equal(isSameOrigin(request('https://evil.example'), url), false);
  assert.equal(isSameOrigin(request('not a url'), url), false);
});

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
const jwks = { keys: [jwk] };
const CLIENT_ID = 'client-123.apps.googleusercontent.com';
const NOW = 1_800_000_000_000;

function b64url(value) {
  return Buffer.from(value).toString('base64url');
}

function signJwt(payload, header = { alg: 'RS256', kid: 'test-key', typ: 'JWT' }) {
  const head = b64url(JSON.stringify(header));
  const body = b64url(JSON.stringify(payload));
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${body}`);
  signer.end();
  return `${head}.${body}.${signer.sign(privateKey).toString('base64url')}`;
}

function googlePayload(overrides = {}) {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: 'google-sub-1',
    email: 'parent@example.com',
    email_verified: true,
    name: 'Parent',
    picture: 'https://example.com/a.png',
    iat: Math.floor(NOW / 1000) - 60,
    exp: Math.floor(NOW / 1000) + 3600,
    ...overrides,
  };
}

test('verifies a valid Google ID token', async () => {
  const user = await verifyGoogleJwt(signJwt(googlePayload()), {
    clientId: CLIENT_ID,
    jwks,
    now: NOW,
  });
  assert.deepEqual(user, {
    sub: 'google-sub-1',
    email: 'parent@example.com',
    name: 'Parent',
    picture: 'https://example.com/a.png',
  });
});

test('rejects invalid Google tokens', async () => {
  const cases = [
    ['wrong audience', signJwt(googlePayload({ aud: 'other' })), 'bad_audience'],
    ['wrong issuer', signJwt(googlePayload({ iss: 'https://evil.example' })), 'bad_issuer'],
    ['expired', signJwt(googlePayload({ exp: Math.floor(NOW / 1000) - 1 })), 'expired'],
    ['unverified email', signJwt(googlePayload({ email_verified: false })), 'email_unverified'],
    ['unknown key', signJwt(googlePayload(), { alg: 'RS256', kid: 'other' }), 'unknown_key'],
    ['bad alg', signJwt(googlePayload(), { alg: 'none', kid: 'test-key' }), 'bad_token'],
  ];
  for (const [label, token, code] of cases) {
    await assert.rejects(
      () => verifyGoogleJwt(token, { clientId: CLIENT_ID, jwks, now: NOW }),
      (error) => error instanceof AuthError && error.code === code,
      label,
    );
  }

  const valid = signJwt(googlePayload());
  const tampered = `${valid.slice(0, -2)}xx`;
  await assert.rejects(
    () => verifyGoogleJwt(tampered, { clientId: CLIENT_ID, jwks, now: NOW }),
    (error) => error instanceof AuthError && error.code === 'bad_signature',
  );
  await assert.rejects(
    () => verifyGoogleJwt(signJwt(googlePayload()), { clientId: '', jwks, now: NOW }),
    (error) => error instanceof AuthError && error.code === 'not_configured',
  );
});
