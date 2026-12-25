import {
  BLOCK_RULES_HEADER,
  BLOCKED_CHANNELS_HEADER,
  type BlockRule,
  encodeBlockedChannelsHeader,
  encodeBlockRulesHeader,
  isBlockedByRules,
  isValidChannelId,
  MAX_BLOCKED_CHANNELS,
  parseBlockRules,
} from '@murakebe/shared';
import protectedList from '@murakebe/shared/blocking/protected.json';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { queryClient } from '@/lib/queryClient';
import { readStored } from '@/lib/storage';

/**
 * Parental filter state.
 *
 * Rules are ordinary words stored next to the rest of the settings, so the
 * filter is active from the first paint without asking for the password. The
 * password only guards the panel: PBKDF2-SHA256 with a random salt and a
 * verifier, kept in memory until the tab closes, with an inactivity lock.
 * There is no recovery; clearing site data resets the filter.
 *
 * This is a speed bump, not a boundary. Rules are readable in localStorage by
 * anyone who can open devtools, and filtering only sees metadata.
 */

export const PROTECTED_TERMS: readonly string[] = protectedList.terms;

const STORAGE_KEY = 'murakebe-blocking';
const AUTO_LOCK_MS = 5 * 60 * 1000;
const ITERATIONS = 210_000;
const MIN_PASSWORD = 4;
const MAX_RULES = 50;
const MAX_RULE_LENGTH = 200;
const MAX_CHANNEL_NAME_LENGTH = 120;

export interface BlockedChannel {
  id: string;
  name: string;
}

export interface BlockingState {
  version: 2;
  rules: string[];
  channels: BlockedChannel[];
  salt: string | null;
  verifier: string | null;
  iterations: number;
}

const EMPTY: BlockingState = {
  version: 2,
  rules: [],
  channels: [],
  salt: null,
  verifier: null,
  iterations: ITERATIONS,
};

let cache: BlockingState | null = null;
let unlockedUntil = 0;
const listeners = new Set<() => void>();

function cleanRules(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const rules: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const rule = item.trim().slice(0, MAX_RULE_LENGTH);
    if (rule.length === 0 || seen.has(rule)) continue;
    seen.add(rule);
    rules.push(rule);
    if (rules.length >= MAX_RULES) break;
  }
  return rules;
}

function cleanChannels(value: unknown): BlockedChannel[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const channels: BlockedChannel[] = [];
  for (const item of value) {
    let rawId: unknown;
    let rawName: unknown;
    if (typeof item === 'string') {
      rawId = item;
      rawName = item;
    } else if (item != null && typeof item === 'object') {
      const record = item as { id?: unknown; name?: unknown };
      rawId = record.id;
      rawName = record.name;
    } else {
      continue;
    }
    if (typeof rawId !== 'string') continue;
    const id = rawId.trim();
    if (!isValidChannelId(id) || seen.has(id)) continue;
    seen.add(id);
    const name =
      typeof rawName === 'string' && rawName.trim().length > 0
        ? rawName.trim().slice(0, MAX_CHANNEL_NAME_LENGTH)
        : id;
    channels.push({ id, name });
    if (channels.length >= MAX_BLOCKED_CHANNELS) break;
  }
  return channels;
}

function read(): BlockingState {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (parsed == null || typeof parsed !== 'object') return EMPTY;
    const value = parsed as Partial<BlockingState>;
    const rules = cleanRules(value.rules);
    const channels = cleanChannels(value.channels);
    const salt = typeof value.salt === 'string' && value.salt.length > 0 ? value.salt : null;
    const verifier =
      typeof value.verifier === 'string' && value.verifier.length > 0 ? value.verifier : null;
    const iterations =
      typeof value.iterations === 'number' && Number.isFinite(value.iterations)
        ? Math.min(1_000_000, Math.max(100_000, Math.round(value.iterations)))
        : ITERATIONS;
    // A salt without a verifier is unusable; treat both as absent.
    if (!salt || !verifier) return { ...EMPTY, rules, channels };
    // Version 1 stored no channels; it migrates in memory and on next write.
    return { version: 2, rules, channels, salt, verifier, iterations };
  } catch {
    return EMPTY;
  }
}

function snapshot(): BlockingState {
  cache ??= read();
  return cache;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persist(next: BlockingState): void {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The filter still applies for this session if storage is full.
  }
  emit();
}

export function useBlocking(): BlockingState {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Raw rules, ready for the request header. */
export function getBlockRules(): string[] {
  return snapshot().rules;
}

export function getBlockedChannelIds(): string[] {
  return snapshot().channels.map((channel) => channel.id);
}

export function isChannelBlocked(
  channelId: string | null | undefined,
  channels: readonly BlockedChannel[] = snapshot().channels,
): boolean {
  return channelId != null && channels.some((channel) => channel.id === channelId);
}

export function addBlockedChannel(channel: BlockedChannel): void {
  const id = channel.id.trim();
  if (!isValidChannelId(id)) return;
  const state = snapshot();
  if (state.channels.some((item) => item.id === id)) return;
  const name = channel.name.trim().slice(0, MAX_CHANNEL_NAME_LENGTH) || id;
  persist({
    ...state,
    channels: [...state.channels, { id, name }].slice(0, MAX_BLOCKED_CHANNELS),
  });
  queryClient.clear();
}

export function removeBlockedChannel(id: string): void {
  const state = snapshot();
  if (!state.channels.some((channel) => channel.id === id)) return;
  persist({ ...state, channels: state.channels.filter((channel) => channel.id !== id) });
  queryClient.clear();
}

/**
 * Headers every request carries. `undefined` means the saved rules and saved
 * channels; an explicit rules list (the panel preview) suppresses saved
 * channels too unless they are passed explicitly.
 */
export function blockHeaderFor(
  rules: readonly string[] | null | undefined,
  channels?: readonly (string | BlockedChannel)[] | null,
): Record<string, string> {
  const activeRules = rules === undefined ? getBlockRules() : (rules ?? []);
  const activeChannels =
    channels === undefined
      ? rules === undefined
        ? getBlockedChannelIds()
        : []
      : (channels ?? []).map((channel) => (typeof channel === 'string' ? channel : channel.id));

  const headers: Record<string, string> = {};
  if (activeRules.length > 0) headers[BLOCK_RULES_HEADER] = encodeBlockRulesHeader(activeRules);
  if (activeChannels.length > 0) {
    headers[BLOCKED_CHANNELS_HEADER] = encodeBlockedChannelsHeader(activeChannels);
  }
  return headers;
}

/** Replace the local filter state with rules synced from the Kids family server. */
export function syncBlockingRules(
  rules: readonly string[],
  channels: readonly BlockedChannel[],
): void {
  persist({ ...EMPTY, rules: cleanRules(rules), channels: cleanChannels(channels) });
  queryClient.clear();
}

/** Parsed rules for local checks such as hiding history entries. */
export function getParsedRules(): BlockRule[] {
  return parseBlockRules(snapshot().rules);
}

export function setBlockRules(rules: readonly string[]): void {
  persist({ ...snapshot(), rules: cleanRules(rules) });
  queryClient.clear();
}

export function isEntryBlocked(
  entry: { title: string; channelName: string; channelId?: string | null },
  rules: readonly BlockRule[],
  channels: readonly BlockedChannel[] = [],
): boolean {
  if (isChannelBlocked(entry.channelId, channels)) return true;
  if (rules.length === 0) return false;
  return isBlockedByRules([entry.title, entry.channelName], rules);
}

export function countBlockedResults(
  results: readonly { title: string; channel: { id: string | null; name: string } }[],
  rules: readonly BlockRule[],
  channels: readonly BlockedChannel[] = [],
): number {
  return results.filter(
    (result) =>
      isChannelBlocked(result.channel.id, channels) ||
      isBlockedByRules([result.title, result.channel.name], rules),
  ).length;
}

export function hasPassword(state: BlockingState = snapshot()): boolean {
  return state.salt != null && state.verifier != null;
}

export function isUnlocked(): boolean {
  return !hasPassword() || Date.now() < unlockedUntil;
}

/** Extend the session while the parent is actively using the panel. */
export function touchBlockPanel(): void {
  if (hasPassword() && Date.now() < unlockedUntil) unlockedUntil = Date.now() + AUTO_LOCK_MS;
}

/**
 * Lock state is not part of the persisted state object, so a separate
 * revision lets subscribers re-render immediately when the panel locks or
 * unlocks instead of waiting for the next one-second tick.
 */
let lockRevision = 0;
const getLockRevision = () => lockRevision;
const getServerLockRevision = () => 0;

export function lockBlockPanel(): void {
  unlockedUntil = 0;
  lockRevision += 1;
  emit();
}

export function lockSecondsLeft(): number {
  return Math.max(0, Math.ceil((unlockedUntil - Date.now()) / 1000));
}

/** Re-render once a second while a password exists, so the lock can expire. */
export function useBlockLock(): { locked: boolean; secondsLeft: number } {
  const state = useBlocking();
  useSyncExternalStore(subscribe, getLockRevision, getServerLockRevision);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!hasPassword(state)) return;
    const timer = window.setInterval(() => tick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  const locked = hasPassword(state) && Date.now() >= unlockedUntil;
  return { locked, secondsLeft: lockSecondsLeft() };
}

export async function setBlockPassword(password: string): Promise<void> {
  if (password.length < MIN_PASSWORD) throw new Error('short_password');
  const salt = randomBytes(16);
  const verifier = await derive(password, salt, ITERATIONS);
  unlockedUntil = Date.now() + AUTO_LOCK_MS;
  lockRevision += 1;
  persist({
    ...snapshot(),
    salt: toBase64(salt),
    verifier: toBase64(verifier),
    iterations: ITERATIONS,
  });
}

export async function verifyBlockPassword(password: string): Promise<boolean> {
  const state = snapshot();
  if (!state.salt || !state.verifier) return true;
  const salt = fromBase64(state.salt);
  const expected = fromBase64(state.verifier);
  if (!salt || !expected) return false;
  const actual = await derive(password, salt, state.iterations);
  return equalBytes(actual, expected);
}

export async function unlockBlockPanel(password: string): Promise<boolean> {
  const ok = await verifyBlockPassword(password);
  if (!ok) return false;
  unlockedUntil = Date.now() + AUTO_LOCK_MS;
  lockRevision += 1;
  emit();
  return true;
}

/** Remove every rule and the password. Only reachable while unlocked. */
export function resetBlocking(): void {
  unlockedUntil = 0;
  persist(EMPTY);
  queryClient.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    cache = read();
    emit();
    queryClient.clear();
  });
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('crypto_unavailable');
  const key = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return new Uint8Array(bits);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return difference === 0;
}
