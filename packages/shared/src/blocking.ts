/**
 * One panel entry after parsing: `raw` is what the parent typed, `terms` and
 * `exceptions` are normalised forms.
 */
export interface BlockRule {
  raw: string;
  terms: string[];
  exceptions: string[];
}

/**
 * Keyword filtering, shared by the interface, the server and (later) Lite.
 *
 * The rules are deliberately small and boring:
 * - normalise Turkish text (İ/i, I/ı, folded accents, apostrophes),
 * - split a user entry into words, "quoted phrases" and -exceptions,
 * - ignore anything shorter than three characters,
 * - a text matches when it contains a term after normalisation.
 *
 * The protected list is passed in, never imported here: the server only needs
 * the user's rules (they arrive in a header), while the interface and Lite
 * need the list itself. Keeping this module pure makes it testable and keeps
 * one implementation for every client.
 */

export const FILTERED_ERROR = 'filtered';
export const BLOCK_RULES_HEADER = 'x-murakebe-blocked';
export const BLOCKED_CHANNELS_HEADER = 'x-murakebe-blocked-channels';

export const MIN_TERM_LENGTH = 3;
export const MAX_BLOCK_RULES = 200;
export const MAX_RULE_LENGTH = 200;
export const MAX_BLOCKED_CHANNELS = 200;
export const MIN_CHANNEL_ID_LENGTH = 10;
export const MAX_CHANNEL_ID_LENGTH = 64;
const MAX_HEADER_LENGTH = 16_000;
const CHANNEL_ID_PATTERN = /^[A-Za-z0-9_-]{10,64}$/;

/** YouTube channel ids look like `UC…`; be permissive but never arbitrary text. */
export function isValidChannelId(value: string): boolean {
  return CHANNEL_ID_PATTERN.test(value);
}

const APOSTROPHES = /['’‘`´]/g;
const MARKS = /\p{M}+/gu;
const NOT_WORD = /[^a-z0-9]+/g;
const TOKEN = /"([^"]*)"|(\S+)/g;
const SPACES = / +/g;
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Fold a text into a comparable form: `İSLÂM`, `islam` and `ISLAM` all become
 * `islam`; `Kur'an` and `Kuran` both become `kuran`.
 */
export function normalizeFilterText(input: string): string {
  return input
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(MARKS, '')
    .replace(APOSTROPHES, '')
    .toLowerCase()
    .replace(NOT_WORD, ' ')
    .trim()
    .replace(SPACES, ' ');
}

/** `ehl-i sünnet` and `ehlisünnet` must match each other. */
function contains(haystack: string, needle: string): boolean {
  if (needle.length === 0) return false;
  if (haystack.includes(needle)) return true;
  const compactHaystack = haystack.replace(SPACES, '');
  const compactNeedle = needle.replace(SPACES, '');
  return compactNeedle.length > 0 && compactHaystack.includes(compactNeedle);
}

/**
 * Parse one panel entry. Returns null when nothing usable is left (for
 * example `-word` alone, or every word shorter than three characters).
 */
export function parseBlockRule(raw: string): BlockRule | null {
  const terms = new Set<string>();
  const exceptions = new Set<string>();

  for (const match of raw.matchAll(TOKEN)) {
    const quoted = match[1];
    const bare = match[2];
    if (quoted === undefined && bare === undefined) continue;

    const isException = quoted === undefined && bare !== undefined && bare.startsWith('-');
    const body = isException ? (bare ?? '').slice(1) : (quoted ?? bare ?? '');
    const normalized = normalizeFilterText(body);
    if (normalized.length < MIN_TERM_LENGTH) continue;

    if (isException) exceptions.add(normalized);
    else terms.add(normalized);
  }

  if (terms.size === 0) return null;
  return { raw: raw.trim(), terms: [...terms], exceptions: [...exceptions] };
}

export function parseBlockRules(raws: readonly string[]): BlockRule[] {
  const rules: BlockRule[] = [];
  for (const raw of raws.slice(0, MAX_BLOCK_RULES)) {
    const rule = parseBlockRule(raw.slice(0, MAX_RULE_LENGTH));
    if (rule) rules.push(rule);
  }
  return rules;
}

/** The first protected term a rule would block, or null when it is allowed. */
export function findProtectedTerm(
  rule: BlockRule,
  protectedTerms: readonly string[],
): string | null {
  for (const term of rule.terms) {
    for (const protectedRaw of protectedTerms) {
      const protectedTerm = normalizeFilterText(protectedRaw);
      if (contains(term, protectedTerm)) return protectedRaw;
    }
  }
  return null;
}

export type BlockRuleCheck =
  | { ok: true; rule: BlockRule }
  | { ok: false; reason: 'empty' | 'protected'; protectedTerm: string | null };

/**
 * Panel validation. A protected term can never be saved as a block rule,
 * whatever spelling or suffix the parent uses.
 */
export function checkBlockRule(raw: string, protectedTerms: readonly string[]): BlockRuleCheck {
  const rule = parseBlockRule(raw);
  if (!rule) return { ok: false, reason: 'empty', protectedTerm: null };
  const protectedTerm = findProtectedTerm(rule, protectedTerms);
  if (protectedTerm) return { ok: false, reason: 'protected', protectedTerm };
  return { ok: true, rule };
}

/** True when one text matches a rule. Exceptions win over positive terms. */
export function matchesBlockRule(text: string, rule: BlockRule): boolean {
  const normalized = normalizeFilterText(text);
  if (normalized.length === 0) return false;
  for (const exception of rule.exceptions) {
    if (contains(normalized, exception)) return false;
  }
  for (const term of rule.terms) {
    if (contains(normalized, term)) return true;
  }
  return false;
}

/** True when any of the fields matches any of the rules. */
export function isBlockedByRules(
  fields: readonly (string | null | undefined)[],
  rules: readonly BlockRule[],
): boolean {
  if (rules.length === 0) return false;
  return fields.some(
    (field) =>
      field != null && field.length > 0 && rules.some((rule) => matchesBlockRule(field, rule)),
  );
}

/** True when a channel description itself matches a rule; the description is scrubbed, not the channel blocked. */
export function isDescriptionBlocked(
  description: string | null | undefined,
  rules: readonly BlockRule[],
): boolean {
  return isBlockedByRules([description], rules);
}

export interface ChannelProfile {
  name?: string | null;
  handle?: string | null;
  description?: string | null;
  /**
   * One first-page sample item per video, short, playlist and post. Items are
   * matched by their title/text; an empty post still counts toward the sample.
   */
  items: readonly (string | null | undefined)[];
}

export interface ChannelClassification {
  blocked: boolean;
  nameMatched: boolean;
  descriptionMatched: boolean;
  matches: number;
  total: number;
  ratio: number;
}

export const CHANNEL_MIN_MATCHES = 3;
export const CHANNEL_MIN_RATIO = 0.3;
export const CHANNEL_DESC_MIN_MATCHES = 2;
export const CHANNEL_DESC_MIN_RATIO = 0.2;

/**
 * Balanced channel-level verdict. One incidental mention must not hide a
 * whole channel, while a channel whose identity or page is substantially
 * about the blocked topic is hidden completely. Individual matching items
 * are always filtered separately by the callers.
 */
export function classifyChannel(
  profile: ChannelProfile,
  rules: readonly BlockRule[],
): ChannelClassification {
  if (rules.length === 0) {
    const total = profile.items.length;
    return {
      blocked: false,
      nameMatched: false,
      descriptionMatched: false,
      matches: 0,
      total,
      ratio: 0,
    };
  }

  const nameMatched = isBlockedByRules([profile.name, profile.handle], rules);
  const descriptionMatched = isBlockedByRules([profile.description], rules);

  let matches = 0;
  for (const item of profile.items) {
    if (isBlockedByRules([item], rules)) matches += 1;
  }
  const total = profile.items.length;
  const ratio = total > 0 ? matches / total : 0;

  const sampleBlocked =
    (matches >= CHANNEL_MIN_MATCHES && ratio >= CHANNEL_MIN_RATIO) ||
    (total >= 2 && matches === total);
  const descriptionBlocked =
    descriptionMatched && matches >= CHANNEL_DESC_MIN_MATCHES && ratio >= CHANNEL_DESC_MIN_RATIO;

  return {
    blocked: nameMatched || sampleBlocked || descriptionBlocked,
    nameMatched,
    descriptionMatched,
    matches,
    total,
    ratio,
  };
}

/**
 * Rules travel from the interface to the local server in one small header:
 * base64url(JSON(string[])). The list never enters a URL, a log line or a
 * telemetry payload.
 */
export function encodeBlockRulesHeader(rules: readonly string[]): string {
  const clean = rules
    .map((rule) => rule.trim())
    .filter((rule) => rule.length > 0)
    .slice(0, MAX_BLOCK_RULES)
    .map((rule) => rule.slice(0, MAX_RULE_LENGTH));
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(clean)));
}

export function decodeBlockRulesHeader(value: string | undefined | null): string[] | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_HEADER_LENGTH) return null;

  const bytes = base64UrlToBytes(trimmed);
  if (!bytes) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const rules: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    const rule = item.trim();
    if (rule.length === 0 || rule.length > MAX_RULE_LENGTH) continue;
    rules.push(rule);
    if (rules.length >= MAX_BLOCK_RULES) break;
  }
  return rules;
}

/** Parent-chosen channel ids ride in their own header; names stay local. */
export function encodeBlockedChannelsHeader(channels: readonly string[]): string {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of channels) {
    const id = item.trim();
    if (!isValidChannelId(id) || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
    if (clean.length >= MAX_BLOCKED_CHANNELS) break;
  }
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(clean)));
}

export function decodeBlockedChannelsHeader(value: string | undefined | null): string[] | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_HEADER_LENGTH) return null;

  const bytes = base64UrlToBytes(trimmed);
  if (!bytes) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const channels: string[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!isValidChannelId(id) || seen.has(id)) continue;
    seen.add(id);
    channels.push(id);
    if (channels.length >= MAX_BLOCKED_CHANNELS) break;
  }
  return channels;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];

    out += BASE64URL.charAt(first >> 2);
    out += BASE64URL.charAt(((first & 0x03) << 4) | ((second ?? 0) >> 4));
    if (second === undefined) break;

    out += BASE64URL.charAt(((second & 0x0f) << 2) | ((third ?? 0) >> 6));
    if (third === undefined) break;

    out += BASE64URL.charAt(third & 0x3f);
  }
  return out;
}

function base64UrlToBytes(value: string): Uint8Array | null {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;

  for (const char of value) {
    if (char === '=') break;
    const index = BASE64URL.indexOf(char);
    if (index < 0) return null;
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}
