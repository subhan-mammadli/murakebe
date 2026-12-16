import {
  checkBlockRule,
  isValidChannelId,
  MAX_BLOCK_RULES,
  MAX_BLOCKED_CHANNELS,
  MAX_RULE_LENGTH,
} from '@murakebe/shared';

/**
 * Pure validation and encoding helpers for the Murakebe Kids parent backend.
 * Nothing here touches D1 or the network, so every rule can be unit-tested.
 */

export const PAIRING_CODE_LENGTH = 8;
export const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PAIRING_TTL_MS = 10 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_PAIRING_ATTEMPTS = 5;
export const MAX_DEVICE_NAME_LENGTH = 80;
export const MAX_FAMILY_NAME_LENGTH = 80;
export const MAX_CHANNEL_NAME_LENGTH = 120;
export const MAX_BODY_BYTES = 64 * 1024;

const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const PAIRING_CODE_PATTERN = new RegExp(`^[${PAIRING_CODE_ALPHABET}]{${PAIRING_CODE_LENGTH}}$`);
const UNRESERVED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function bytesToBase64Url(bytes) {
  let out = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    out += UNRESERVED.charAt(first >> 2);
    out += UNRESERVED.charAt(((first & 0x03) << 4) | ((second ?? 0) >> 4));
    if (second === undefined) break;
    out += UNRESERVED.charAt(((second & 0x0f) << 2) | ((third ?? 0) >> 6));
    if (third === undefined) break;
    out += UNRESERVED.charAt(third & 0x3f);
  }
  return out;
}

function hex(bytes) {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

export function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return hex(new Uint8Array(digest));
}

export async function hmacHex(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return hex(new Uint8Array(mac));
}

export function sanitizeFamilyName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/\s+/g, ' ').slice(0, MAX_FAMILY_NAME_LENGTH);
  return name.length > 0 ? name : null;
}

export function validateDeviceId(value) {
  return typeof value === 'string' && DEVICE_ID_PATTERN.test(value.trim()) ? value.trim() : null;
}

export function sanitizeDeviceName(value) {
  if (typeof value !== 'string') return 'Kids device';
  const name = value.trim().replace(/\s+/g, ' ').slice(0, MAX_DEVICE_NAME_LENGTH);
  return name.length > 0 ? name : 'Kids device';
}

/**
 * Validate parent-entered rules. Empty lines are ignored; protected terms are
 * refused in every spelling just like the main app.
 */
export function validateRules(input, protectedTerms) {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'rules_required', message: 'Rules must be a list.' };
  }
  const rules = [];
  const seen = new Set();
  for (let index = 0; index < input.length; index += 1) {
    const item = input[index];
    if (typeof item !== 'string') {
      return { ok: false, error: 'rule_invalid', message: 'A rule is not text.', index };
    }
    const raw = item.trim();
    if (raw.length === 0) continue;
    if (raw.length > MAX_RULE_LENGTH) {
      return { ok: false, error: 'rule_too_long', message: 'A rule is too long.', index };
    }
    const check = checkBlockRule(raw, protectedTerms);
    if (!check.ok) {
      if (check.reason === 'empty') continue;
      return {
        ok: false,
        error: 'rule_protected',
        message: 'A protected term cannot be blocked.',
        protectedTerm: check.protectedTerm,
        index,
      };
    }
    if (seen.has(raw)) continue;
    seen.add(raw);
    rules.push(raw);
    if (rules.length > MAX_BLOCK_RULES) {
      return { ok: false, error: 'too_many_rules', message: 'Too many rules.' };
    }
  }
  return { ok: true, rules };
}

export function validateChannels(input) {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'channels_required', message: 'Channels must be a list.' };
  }
  const channels = [];
  const seen = new Set();
  for (let index = 0; index < input.length; index += 1) {
    const item = input[index];
    let rawId;
    let rawName;
    if (typeof item === 'string') {
      rawId = item;
      rawName = item;
    } else if (item != null && typeof item === 'object') {
      rawId = item.id;
      rawName = item.name;
    } else {
      continue;
    }
    if (typeof rawId !== 'string') {
      return { ok: false, error: 'channel_invalid', message: 'Invalid channel id.', index };
    }
    const id = rawId.trim();
    if (!isValidChannelId(id)) {
      return { ok: false, error: 'channel_invalid', message: 'Invalid channel id.', index };
    }
    if (seen.has(id)) continue;
    seen.add(id);
    const name =
      typeof rawName === 'string' && rawName.trim().length > 0
        ? rawName.trim().slice(0, MAX_CHANNEL_NAME_LENGTH)
        : id;
    channels.push({ id, name });
    if (channels.length > MAX_BLOCKED_CHANNELS) {
      return { ok: false, error: 'too_many_channels', message: 'Too many channels.' };
    }
  }
  return { ok: true, channels };
}

export function parseStoredRules(value) {
  try {
    const parsed = JSON.parse(value ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => typeof item === 'string').slice(0, MAX_BLOCK_RULES);
  } catch {
    return [];
  }
}

export function parseStoredChannels(value) {
  try {
    const parsed = JSON.parse(value ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const result = validateChannels(parsed);
    return result.ok ? result.channels : [];
  } catch {
    return [];
  }
}

export function normalizePairingCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.replace(/[\s-]+/g, '').toUpperCase();
  return PAIRING_CODE_PATTERN.test(code) ? code : null;
}

export function generatePairingCode(random = crypto) {
  const bytes = new Uint8Array(PAIRING_CODE_LENGTH);
  random.getRandomValues(bytes);
  let code = '';
  // 256 is divisible by the alphabet length (32), so `% 32` is unbiased.
  for (const byte of bytes) code += PAIRING_CODE_ALPHABET[byte % PAIRING_CODE_ALPHABET.length];
  return code;
}

export function pairingExpiry(now, ttl = PAIRING_TTL_MS) {
  return now + ttl;
}

export function pairingUri(code) {
  return `murakebe-kids://pair?code=${code}`;
}

export function isSameOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === url.origin;
  } catch {
    return false;
  }
}
