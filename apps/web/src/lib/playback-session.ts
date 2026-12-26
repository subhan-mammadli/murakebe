/** Native audio playback that survived a PiP-close handoff (see PlaybackState.kt). */
export interface NativePlaybackSession {
  active: boolean;
  playing: boolean;
  videoId: string;
  audioId: string | null;
  title: string;
  channel: string;
  positionSeconds: number;
  durationSeconds: number;
}

/** Result of taking playback back from the native audio player. */
export interface NativePlaybackTakeover {
  active: boolean;
  playing: boolean;
  positionSeconds: number;
}

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Validates the bridge response before the app navigates anywhere. An inactive
 * or id-less session must never redirect the fresh launch.
 */
export function parseNativePlaybackSession(raw: unknown): NativePlaybackSession | null {
  if (raw == null || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (data.active !== true) return null;
  const videoId = typeof data.videoId === 'string' ? data.videoId.trim() : '';
  if (!videoId) return null;
  const audioId =
    typeof data.audioId === 'string' && data.audioId.trim().length > 0 ? data.audioId.trim() : null;
  return {
    active: true,
    playing: data.playing === true,
    videoId,
    audioId,
    title: typeof data.title === 'string' ? data.title : '',
    channel: typeof data.channel === 'string' ? data.channel : '',
    positionSeconds: nonNegative(data.positionSeconds),
    durationSeconds: nonNegative(data.durationSeconds),
  };
}

/**
 * Only a fresh root launch is redirected to the restored watch page. Deep links
 * and in-app routes are left alone so an incoming link keeps priority.
 */
export function restoreWatchPath(
  pathname: string,
  session: NativePlaybackSession | null,
): string | null {
  if (!session) return null;
  if (pathname !== '/' && pathname !== '/index.html') return null;
  return `/watch/${encodeURIComponent(session.videoId)}`;
}
