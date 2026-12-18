import { App } from '@capacitor/app';
import { useSyncExternalStore } from 'react';

import { syncBlockingRules } from '@/lib/blocking';
import {
  consumePairingCode,
  isKidsEdition,
  type KidsChannel,
  type KidsPairResult,
  type KidsRefreshResult,
  onPairingCode,
  pairKids,
  refreshKidsConfig,
} from '@/lib/native';

/**
 * Murakebe Kids gate.
 *
 * Only the separately packaged Kids APK activates this store. The main app is
 * untouched and stays local-only. In Kids mode rules come from the family
 * Worker, never from local editable settings, and the app stays locked until a
 * successful config fetch (fail-closed on missing/revoked credentials or an
 * unreachable server).
 */

export type KidsPhase = 'boot' | 'ready' | 'pairing' | 'locked';
export type KidsReason =
  'unpaired' | 'unauthorized' | 'network_error' | 'server_error' | 'not_configured' | null;

export interface KidsState {
  active: boolean;
  phase: KidsPhase;
  reason: KidsReason;
  syncing: boolean;
  pairingBusy: boolean;
  pairError: string | null;
  pendingCode: string | null;
  familyName: string | null;
  ruleCount: number;
  channelCount: number;
}

const INITIAL: KidsState = {
  active: false,
  phase: 'boot',
  reason: null,
  syncing: false,
  pairingBusy: false,
  pairError: null,
  pendingCode: null,
  familyName: null,
  ruleCount: 0,
  channelCount: 0,
};

let state: KidsState = INITIAL;
const listeners = new Set<() => void>();
let started = false;

function update(patch: Partial<KidsState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useKids(): KidsState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
}

export function normalizePairingCode(raw: string): string {
  return raw
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .slice(0, 8);
}

function applySyncedRules(
  rules: readonly string[] | undefined,
  channels: readonly KidsChannel[] | undefined,
): { ruleCount: number; channelCount: number } {
  const cleanRules = (rules ?? []).filter((rule): rule is string => typeof rule === 'string');
  const cleanChannels: Array<{ id: string; name: string }> = [];
  const seen = new Set<string>();
  for (const channel of channels ?? []) {
    if (!channel || typeof channel.id !== 'string') continue;
    const id = channel.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name =
      typeof channel.name === 'string' && channel.name.trim().length > 0 ? channel.name.trim() : id;
    cleanChannels.push({ id, name });
  }
  syncBlockingRules(cleanRules, cleanChannels);
  return { ruleCount: cleanRules.length, channelCount: cleanChannels.length };
}

export async function refreshKids(): Promise<void> {
  if (!isKidsEdition()) return;
  update({ syncing: true, pairError: null });
  let result: KidsRefreshResult;
  try {
    result = await refreshKidsConfig();
  } catch {
    result = { status: 'network_error' };
  }
  if (result.status === 'ok') {
    const counts = applySyncedRules(result.rules, result.channels);
    update({
      phase: 'ready',
      reason: null,
      syncing: false,
      pairingBusy: false,
      pairError: null,
      familyName: result.familyName ?? null,
      ...counts,
    });
    return;
  }
  if (result.status === 'unpaired' || result.status === 'unauthorized') {
    applySyncedRules([], []);
    update({
      phase: 'pairing',
      reason: result.status,
      syncing: false,
      pairingBusy: false,
      familyName: null,
      ruleCount: 0,
      channelCount: 0,
    });
    return;
  }
  applySyncedRules([], []);
  update({
    phase: 'locked',
    reason: result.status,
    syncing: false,
    pairingBusy: false,
    familyName: null,
    ruleCount: 0,
    channelCount: 0,
  });
}

export async function pairDevice(rawCode: string): Promise<void> {
  if (!isKidsEdition() || state.pairingBusy) return;
  const code = normalizePairingCode(rawCode);
  if (code.length !== 8) {
    update({ pairError: 'invalid_code' });
    return;
  }
  update({ pairingBusy: true, pairError: null });
  let result: KidsPairResult;
  try {
    result = await pairKids(code);
  } catch {
    result = { ok: false, error: 'network_error' };
  }
  if (result.ok) {
    const counts = applySyncedRules(result.rules, result.channels);
    update({
      phase: 'ready',
      reason: null,
      syncing: false,
      pairingBusy: false,
      pairError: null,
      pendingCode: null,
      familyName: result.familyName ?? null,
      ...counts,
    });
    return;
  }
  update({ pairingBusy: false, pairError: result.error || 'server_error' });
}

export function clearPairError(): void {
  if (state.pairError) update({ pairError: null });
}

async function consumeIncomingCode(): Promise<void> {
  try {
    const { code } = await consumePairingCode();
    if (code) {
      update({ pendingCode: normalizePairingCode(code), pairError: null });
    }
  } catch {
    // The code can still be typed manually.
  }
}

export async function initKids(): Promise<void> {
  if (!isKidsEdition() || started) return;
  started = true;
  update({ active: true, phase: 'boot', reason: null, syncing: true });

  try {
    await onPairingCode(({ code }) => {
      update({ pendingCode: normalizePairingCode(code), pairError: null });
    });
  } catch {
    // Deep-link events are optional; manual entry still works.
  }

  try {
    await App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return;
      void consumeIncomingCode();
      void refreshKids();
    });
  } catch {
    // Resume refresh is best-effort; boot already fetched fresh rules.
  }

  await consumeIncomingCode();
  await refreshKids();
}
