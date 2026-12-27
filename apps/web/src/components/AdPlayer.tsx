import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { StarLoader } from '@/components/StarLoader';
import { resumePosition, saveProgress } from '@/lib/history';
import { formatClock } from '@/lib/utils';

interface YouTubePlayer {
  destroy: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
}

interface YouTubeEvent {
  data: number;
  target: YouTubePlayer;
}

interface YouTubeNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayer }) => void;
        onStateChange?: (event: YouTubeEvent) => void;
        onError?: (event: YouTubeEvent) => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_SRC = 'https://www.youtube.com/iframe_api';
const INIT_TIMEOUT_MS = 10_000;
const PLAYING = 1;
const ENDED = 0;

let apiPromise: Promise<YouTubeNamespace> | null = null;

/** Loads YouTube's IFrame Player API at most once per page. */
function loadYouTubeApi(): Promise<YouTubeNamespace> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);

  apiPromise ??= new Promise<YouTubeNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('IFrame API did not initialize'));
    };

    const script = document.createElement('script');
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => reject(new Error('IFrame API could not be loaded'));
    document.head.appendChild(script);
  });

  // Let a later video retry after a transient network failure.
  return apiPromise.catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
}

interface AdPlayerProps {
  /** The YouTube id is all the embed needs; metadata extraction is optional. */
  videoId: string;
  durationSeconds?: number | null;
  /** Description timestamp click: seek the embedded player once it is ready. */
  seekRequest?: { seconds: number; token: number } | null;
  /** Called once when the embed cannot play, so the viewer can try clean mode. */
  onFallback: () => void;
}

/**
 * The ad-supported path: YouTube's own embedded player, with no custom quality,
 * subtitle or download controls around it. Anything unexpected — a blocked
 * embed, a removed video, a script that never loads — hands control back to the
 * clean player instead of leaving a black rectangle. It works from the video
 * id alone, so it stays available even when metadata extraction fails.
 */
export function AdPlayer({
  videoId,
  durationSeconds = null,
  seekRequest = null,
  onFallback,
}: AdPlayerProps) {
  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const startedRef = useRef(false);
  const readyRef = useRef(false);
  const fallbackRef = useRef(false);
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  const [ready, setReady] = useState(false);
  const [resumeFrom] = useState(() => resumePosition(videoId));
  const [showResume, setShowResume] = useState(() => resumeFrom != null);

  const fail = useCallback(() => {
    if (fallbackRef.current) return;
    fallbackRef.current = true;
    onFallbackRef.current();
  }, []);

  useEffect(() => {
    if (!showResume) return;
    const timer = window.setTimeout(() => setShowResume(false), 8000);
    return () => window.clearTimeout(timer);
  }, [showResume]);

  useEffect(() => {
    if (!seekRequest || !ready) return;
    const player = playerRef.current;
    if (!player) return;
    const reported = player.getDuration();
    const max = Number.isFinite(reported) && reported > 0 ? reported : seekRequest.seconds;
    player.seekTo(Math.min(Math.max(seekRequest.seconds, 0), max), true);
    setShowResume(false);
  }, [seekRequest, ready]);

  useEffect(() => {
    let cancelled = false;
    let initTimer: number | null = null;
    let saveTimer: number | null = null;

    const persist = () => {
      const player = playerRef.current;
      if (!player || !startedRef.current) return;
      const reported = player.getDuration();
      const duration = Number.isFinite(reported) && reported > 0 ? reported : durationSeconds;
      if (duration != null && duration > 0) {
        saveProgress(videoId, player.getCurrentTime(), duration);
      }
    };

    initTimer = window.setTimeout(() => {
      if (!cancelled && !readyRef.current) fail();
    }, INIT_TIMEOUT_MS);

    void loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;

        playerRef.current = new YT.Player(hostRef.current, {
          videoId,
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: 1,
            rel: 0,
            playsinline: 1,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              if (initTimer != null) window.clearTimeout(initTimer);
              const frame = hostRef.current?.querySelector('iframe');
              if (frame) {
                frame.style.width = '100%';
                frame.style.height = '100%';
                frame.style.border = '0';
              }
              if (resumeFrom != null) {
                event.target.seekTo(resumeFrom, true);
              }
              readyRef.current = true;
              setReady(true);
              saveTimer = window.setInterval(persist, 5000);
            },
            onStateChange: (event) => {
              if (event.data === PLAYING) startedRef.current = true;
              if (event.data === ENDED) persist();
            },
            onError: () => {
              if (!cancelled) fail();
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) fail();
      });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (initTimer != null) window.clearTimeout(initTimer);
      if (saveTimer != null) window.clearInterval(saveTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      persist();
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoId, durationSeconds, resumeFrom, fail]);

  const restart = () => {
    playerRef.current?.seekTo(0, true);
    startedRef.current = true;
    setShowResume(false);
    saveProgress(videoId, 0, durationSeconds);
  };

  return (
    <div className="ad-player-frame relative aspect-video w-full overflow-hidden">
      <div className="ad-player-surface">
        <div ref={hostRef} className="absolute inset-0 h-full w-full" />

        {!ready ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/70">
            <StarLoader label={t('watch.preparing')} size={30} />
          </div>
        ) : null}

        {showResume && ready ? (
          <div className="ad-resume-pill absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-1.25rem)] items-center gap-2 px-3 py-1.5 text-[11px] text-white/85 backdrop-blur sm:left-3.5 sm:top-3.5">
            <RotateCcw size={12} className="shrink-0 text-gold-bright" aria-hidden="true" />
            <span className="truncate">
              {t('player.resumeNotice', { time: formatClock(resumeFrom ?? 0) })}
            </span>
            <button
              type="button"
              onClick={restart}
              className="ad-resume-restart shrink-0 px-2 py-0.5 text-[10.5px] font-medium text-gold-bright transition-colors"
            >
              {t('player.restart')}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
