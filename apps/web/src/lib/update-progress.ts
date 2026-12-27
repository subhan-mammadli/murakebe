/**
 * Pure state machine for the Android self-update download.
 *
 * The native plugin starts a download in a background thread and reports
 * progress and completion through Capacitor events. Keeping the transitions
 * here makes sure a failed or finished download always releases the button
 * again and never leaves the UI stuck on "downloading".
 */

export type UpdateDownloadPhase =
  'idle' | 'starting' | 'downloading' | 'verifying' | 'ready' | 'error';

export type UpdateDownloadError = 'start' | 'download';

export interface UpdateDownloadState {
  version: string | null;
  phase: UpdateDownloadPhase;
  received: number;
  total: number;
  error: UpdateDownloadError | null;
}

export const IDLE_DOWNLOAD: UpdateDownloadState = {
  version: null,
  phase: 'idle',
  received: 0,
  total: 0,
  error: null,
};

export interface UpdateProgressEvent {
  version: string;
  received: number;
  total: number;
}

function matchesVersion(state: UpdateDownloadState, version: string): boolean {
  return state.version === null || state.version === version;
}

export function startDownload(version: string): UpdateDownloadState {
  return { version, phase: 'starting', received: 0, total: 0, error: null };
}

export function markDownloadFailed(
  state: UpdateDownloadState,
  version: string,
  error: UpdateDownloadError,
): UpdateDownloadState {
  if (!matchesVersion(state, version)) return state;
  return {
    version,
    phase: 'error',
    received: 0,
    total: state.version === version ? state.total : 0,
    error,
  };
}

export function applyDownloadProgress(
  state: UpdateDownloadState,
  event: UpdateProgressEvent,
): UpdateDownloadState {
  if (!matchesVersion(state, event.version)) return state;
  if (event.received < 0) return markDownloadFailed(state, event.version, 'download');
  if (state.phase === 'ready') return state;

  if (event.total > 0) {
    const received = Math.max(0, event.received);
    const total = event.total;
    if (received >= total) {
      return { version: event.version, phase: 'verifying', received: total, total, error: null };
    }
    return { version: event.version, phase: 'downloading', received, total, error: null };
  }

  return {
    version: event.version,
    phase: 'downloading',
    received: Math.max(0, event.received),
    total: 0,
    error: null,
  };
}

export function applyDownloadReady(
  state: UpdateDownloadState,
  version: string,
): UpdateDownloadState {
  if (!matchesVersion(state, version)) return state;
  const total = state.version === version ? state.total : 0;
  return {
    version,
    phase: 'ready',
    received: total,
    total,
    error: null,
  };
}

export function isDownloadBusy(state: UpdateDownloadState): boolean {
  return state.phase === 'starting' || state.phase === 'downloading' || state.phase === 'verifying';
}

/** Rounded 0–100 while downloading, 100 once complete, null when unknown. */
export function downloadPercent(state: UpdateDownloadState): number | null {
  if (state.phase === 'verifying' || state.phase === 'ready') return 100;
  if (state.phase !== 'downloading' || state.total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((state.received / state.total) * 100)));
}
