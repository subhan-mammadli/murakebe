import type { StreamInfo, Video } from '@murakebe/shared';
import type { MediaPlayerClass } from 'dashjs';
import {
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Gauge,
  Maximize,
  Minimize,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { MurakebeLogo } from '@/components/nisbet';
import { resumePosition, saveProgress } from '@/lib/history';
import {
  apiUrl,
  clearRestoredNativeSession,
  type FullscreenOrientation,
  isNative,
  onNativeAppBackground,
  onNativeBack,
  onNativeMediaCommand,
  onNativePipChange,
  restoredSessionFor,
  setNativeFullscreen,
  setNativePlaybackState,
  takeoverNativePlayback,
} from '@/lib/native';
import {
  clampSeekTarget,
  doubleTapWindowFor,
  HOLD_DELAY_MS,
  HOLD_MOVE_TOLERANCE_PX,
  HOLD_SPEED,
  isDoubleTap,
  playbackRateFor,
  SEEK_STEP_SECONDS,
  seekDirectionFromX,
  type TapRecord,
} from '@/lib/player-gestures';
import { updateSettings, useSettings } from '@/lib/settings';
import { cn, formatClock, isEditableTarget } from '@/lib/utils';

export interface PlayerSeekRequest {
  seconds: number;
  token: number;
}

interface PlayerProps {
  video: Video;
  stream: StreamInfo;
  /** Switch the dubbed/original audio track; handled by the page query. */
  onAudioSelect?: (id: string | null) => void;
  /** External seek request (clickable description timestamps). */
  seekRequest?: PlayerSeekRequest | null;
}

const HIDE_DELAY_MS = 2600;
const VOLUME_KEY = 'murakebe-volume';
const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

type SettingsView = 'main' | 'subtitles' | 'audio' | 'quality' | 'speed';

function readStoredVolume(): number | null {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (raw == null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
  } catch {
    return null;
  }
}

function saveVolume(value: number) {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(Math.round(value * 100) / 100));
  } catch {
    // Storage can be unavailable in private windows.
  }
}

export function Player({ video, stream, onAudioSelect, seekRequest }: PlayerProps) {
  const { t, i18n } = useTranslation();
  const settings = useSettings();

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<MediaPlayerClass | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | null>(null);
  const clickTimer = useRef<number | null>(null);
  const holdTimer = useRef<number | null>(null);
  const seekFeedbackTimer = useRef<number | null>(null);
  const holdPointerRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const holdActiveRef = useRef(false);
  const suppressClickRef = useRef(false);
  const lastClickRef = useRef<TapRecord | null>(null);
  const seekFeedbackKeyRef = useRef(0);
  const seekBarRef = useRef<HTMLDivElement>(null);
  const settingsListRef = useRef<HTMLDivElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const overControlsRef = useRef(false);
  const lastVolumeRef = useRef(1);
  const wasPlayingRef = useRef(false);
  const controlsVisibleRef = useRef(true);
  const lastPointerTypeRef = useRef<string>('mouse');
  const exitFullscreenRef = useRef<() => Promise<void>>(async () => {});

  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [ended, setEnded] = useState(false);
  const [duration, setDuration] = useState(video.durationSeconds ?? 0);
  const [current, setCurrent] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => readStoredVolume() ?? 1);
  const [muted, setMuted] = useState(() => readStoredVolume() === 0);
  const [fullscreen, setFullscreen] = useState(false);
  const [nativeFs, setNativeFs] = useState(false);
  const [fullscreenOrientation, setFullscreenOrientation] =
    useState<FullscreenOrientation>('landscape');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quality, setQuality] = useState<number | 'auto'>(settings.defaultQuality);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<SettingsView>('main');
  const [speed, setSpeed] = useState(1);
  const [boosting, setBoosting] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<{ delta: number; key: number } | null>(null);
  const [seekHover, setSeekHover] = useState<number | null>(null);
  const [pipActive, setPipActive] = useState(false);
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const [subtitleFailed, setSubtitleFailed] = useState(false);
  const [inPip, setInPip] = useState(false);
  const subtitles = stream.subtitles ?? [];

  controlsVisibleRef.current = controlsVisible;

  const speedRef = useRef(speed);
  speedRef.current = speed;

  const defaultQualityRef = useRef(settings.defaultQuality);
  defaultQualityRef.current = settings.defaultQuality;

  // A reopened app may return to this video while native audio is still
  // playing from a PiP-close handoff; take playback back once the video can play.
  const [restoredSession] = useState(() => restoredSessionFor(video.id));
  const takeoverStartedRef = useRef(false);

  // Read once per video (the page remounts the player with a key).
  const [resumeFrom] = useState(() => (restoredSession ? null : resumePosition(video.id)));
  const [showResume, setShowResume] = useState(() => resumeFrom != null);
  const resumeTarget = useRef<number | null>(resumeFrom);
  const resumeApplied = useRef(restoredSession != null);

  const currentRef = useRef(0);
  const durationRef = useRef(video.durationSeconds ?? 0);
  currentRef.current = current;
  durationRef.current = duration;
  // Opening a video and leaving again must not wipe a saved resume position.
  const startedRef = useRef(false);

  const progress = duration > 0 ? Math.min(1, current / duration) : 0;
  const bufferedRatio = duration > 0 ? Math.min(1, buffered / duration) : 0;
  const qualities = stream.mode === 'dash' ? (stream.qualities ?? []) : [];
  const activeSubtitle = subtitles.find((track) => track.language === subtitle) ?? null;

  const subtitleName = (track: (typeof subtitles)[number]): string => {
    let label = track.label;
    try {
      label =
        new Intl.DisplayNames([i18n.language], { type: 'language' }).of(track.language) ?? label;
    } catch {
      // Keep the server label.
    }
    return track.automatic ? `${label} · ${t('player.subtitleAuto')}` : label;
  };

  const audioTracks = stream.audioTracks ?? [];
  const audioName = (track: (typeof audioTracks)[number]): string => {
    let name = track.label;
    try {
      name =
        new Intl.DisplayNames([i18n.language], { type: 'language' }).of(track.language) ??
        track.label;
    } catch {
      // Keep the server label.
    }
    return track.original ? `${name} · ${t('watch.audioOriginal')}` : name;
  };
  const currentAudio =
    audioTracks.find((track) => track.id === stream.selectedAudio) ??
    audioTracks.find((track) => track.original) ??
    audioTracks[0];

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current != null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    clearHideTimer();
    const element = videoRef.current;
    if (element && !element.paused && !overControlsRef.current) {
      hideTimer.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, HIDE_DELAY_MS);
    }
  }, [clearHideTimer]);

  /** End a held 2x boost and restore the chosen playback speed. */
  const stopHoldSpeed = useCallback((suppressClick = false) => {
    if (holdTimer.current != null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    holdPointerRef.current = null;
    if (holdActiveRef.current) {
      holdActiveRef.current = false;
      const element = videoRef.current;
      if (element) element.playbackRate = speedRef.current;
      setBoosting(false);
      if (suppressClick) suppressClickRef.current = true;
    }
  }, []);

  // A new stream starts from the preferred quality, when that height exists.
  // biome-ignore lint/correctness/useExhaustiveDependencies: stream identity marks a new video
  useEffect(() => {
    setQuality(defaultQualityRef.current);
  }, [stream]);

  // The resume notice is a hint, not a modal: it steps aside on its own.
  useEffect(() => {
    if (!showResume) return;
    const timer = window.setTimeout(() => setShowResume(false), 12000);
    return () => window.clearTimeout(timer);
  }, [showResume]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt forces a fresh player on reload
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;

    if (startedRef.current && element.currentTime > 1) {
      resumeTarget.current = element.currentTime;
      wasPlayingRef.current = !element.paused;
    }

    setError(null);
    setWaiting(true);
    setEnded(false);
    setCurrent(0);
    setBuffered(0);
    resumeApplied.current = restoredSession != null && !takeoverStartedRef.current;

    if (stream.mode === 'progressive') {
      element.src = apiUrl(stream.url);
      element.load();
      return () => {
        element.removeAttribute('src');
        element.load();
      };
    }

    let cancelled = false;
    let player: MediaPlayerClass | null = null;

    const applyPreferredQuality = (target: MediaPlayerClass) => {
      const wanted = defaultQualityRef.current;
      if (wanted === 'auto') return;

      const available = (stream.qualities ?? [])
        .filter((option) => option.height <= wanted)
        .sort((a, b) => b.height - a.height);
      const best = available[0];
      if (!best) return;

      target.updateSettings({
        streaming: { abr: { autoSwitchBitrate: { video: false } } },
      });
      try {
        target.setRepresentationForTypeById('video', `v${best.height}`, true);
        setQuality(best.height);
      } catch {
        // The manifest may not be ready yet; adaptive playback continues.
      }
    };

    void import('dashjs')
      .then((module) => {
        if (cancelled) return;
        player = module.MediaPlayer().create();
        playerRef.current = player;

        const compact = window.matchMedia('(max-width: 640px)').matches;
        player.updateSettings({
          streaming: {
            abr: {
              initialBitrate: {
                video: compact ? 500_000 : 1_000_000,
                audio: 128_000,
              },
            },
          },
        });

        player.on('streamInitialized', () => {
          setWaiting(false);
          if (player) applyPreferredQuality(player);
        });

        player.on('error', (event: unknown) => {
          const message =
            event != null &&
            typeof event === 'object' &&
            'error' in event &&
            event.error != null &&
            typeof event.error === 'object' &&
            'message' in event.error &&
            typeof event.error.message === 'string'
              ? event.error.message
              : t('player.errorLoad');
          setError(message);
          setWaiting(false);
        });

        player.initialize(element, apiUrl(stream.manifestUrl), false);
      })
      .catch(() => {
        if (!cancelled) {
          setError(t('player.errorPlayer'));
          setWaiting(false);
        }
      });

    return () => {
      cancelled = true;
      player?.reset();
      playerRef.current = null;
    };
  }, [stream, attempt, t, restoredSession]);

  // The native layer owns the Android PiP window; mirror it here so the
  // player chrome can disappear while the video is in the small window.
  useEffect(() => {
    if (!isNative()) return;
    let mounted = true;
    let handle: { remove: () => Promise<void> } | undefined;
    void onNativePipChange(({ inPip: value }) => setInPip(value)).then((listener) => {
      if (mounted) handle = listener;
      else void listener.remove();
    });
    return () => {
      mounted = false;
      void handle?.remove();
    };
  }, []);

  // Media session / notification / lock-screen controls (play, pause, seek)
  // are mirrored into the page. They never add chrome in PiP.
  useEffect(() => {
    if (!isNative()) return;
    let mounted = true;
    let handle: { remove: () => Promise<void> } | undefined;
    void onNativeMediaCommand(({ command, position }) => {
      const element = videoRef.current;
      if (!element) return;
      if (command === 'pause') {
        element.pause();
        return;
      }
      if (command === 'seek') {
        if (typeof position !== 'number' || !Number.isFinite(position)) return;
        const max =
          Number.isFinite(element.duration) && element.duration > 0 ? element.duration : position;
        const next = Math.min(Math.max(position, 0), max);
        element.currentTime = next;
        setCurrent(next);
        return;
      }
      if (command === 'play') {
        void element.play().catch(() => undefined);
        return;
      }
      if (command === 'toggle') {
        if (element.paused) void element.play().catch(() => undefined);
        else element.pause();
      }
    }).then((listener) => {
      if (mounted) handle = listener;
      else void listener.remove();
    });
    return () => {
      mounted = false;
      void handle?.remove();
    };
  }, []);

  // Native back (hardware/gesture) leaves fullscreen before the router pops.
  useEffect(() => {
    if (!isNative() || !nativeFs) return;
    return onNativeBack(() => {
      void exitFullscreenRef.current();
      return true;
    });
  }, [nativeFs]);

  // Native fullscreen is a fixed, full-viewport layer; keep the page behind
  // it from scrolling while it is open.
  useEffect(() => {
    if (!nativeFs) return;
    const root = document.documentElement;
    root.classList.add('player-fullscreen');
    return () => root.classList.remove('player-fullscreen');
  }, [nativeFs]);

  // Leaving the player must restore bars/orientation if fullscreen was on.
  useEffect(() => {
    return () => {
      if (isNative()) void setNativeFullscreen(false).catch(() => undefined);
    };
  }, []);

  // Tell Android whether to enter PiP (video), keep a music-mode media
  // session alive (audio, no PiP, screen may sleep), and whether the screen
  // must stay awake. Paused playback in music mode stays resumable from the
  // lock screen; switching to another page or ending stops the session.
  // While playing, Android extrapolates the session position itself, so a
  // five-second heartbeat is enough; seeks and pauses report immediately.
  // In PiP the exact position is reported so closing PiP can hand the native
  // audio player the same spot.
  const positionForNative = playing ? (inPip ? current : Math.floor(current / 5) * 5) : current;
  const backgroundAllowed = settings.musicMode || settings.backgroundPlay;
  useEffect(() => {
    if (!isNative()) return;
    const element = videoRef.current;
    const active = playing && !ended && !error && backgroundAllowed;
    const session = settings.musicMode && !ended && !error && (playing || startedRef.current);
    void setNativePlaybackState({
      playing: active,
      musicMode: settings.musicMode,
      session,
      title: video.title,
      channel: video.channel.name,
      kind: settings.musicMode ? 'audio' : 'video',
      positionSeconds: positionForNative,
      durationSeconds: Number.isFinite(duration) ? duration : 0,
      videoWidth: waiting ? 0 : (element?.videoWidth ?? 0),
      videoHeight: waiting ? 0 : (element?.videoHeight ?? 0),
      audioUrl: stream.audioUrl ? apiUrl(stream.audioUrl) : undefined,
      videoId: video.id,
      audioId: stream.selectedAudio ?? null,
    }).catch(() => undefined);
  }, [
    playing,
    waiting,
    ended,
    error,
    backgroundAllowed,
    settings.musicMode,
    video.id,
    video.title,
    video.channel.name,
    positionForNative,
    duration,
    stream.audioUrl,
    stream.selectedAudio,
  ]);

  useEffect(() => {
    if (!isNative()) return;
    return () => {
      void setNativePlaybackState({ playing: false }).catch(() => undefined);
    };
  }, []);

  // Description timestamps ask the player to seek; wait for metadata if the
  // stream is still loading. The request is consumed once applied.
  useEffect(() => {
    if (!seekRequest) return;
    const element = videoRef.current;
    if (!element) return;
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      const total =
        Number.isFinite(element.duration) && element.duration > 0
          ? element.duration
          : durationRef.current;
      if (!Number.isFinite(total) || total <= 0) return;
      const next = Math.min(Math.max(seekRequest.seconds, 0), Math.max(0, total - 0.25));
      resumeTarget.current = null;
      resumeApplied.current = true;
      setShowResume(false);
      element.currentTime = next;
      setCurrent(next);
      revealControls();
    };
    if (element.readyState >= 1) apply();
    else element.addEventListener('loadedmetadata', apply, { once: true });
    return () => {
      cancelled = true;
      element.removeEventListener('loadedmetadata', apply);
    };
  }, [seekRequest, revealControls]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;

    const syncDuration = () => {
      if (Number.isFinite(element.duration) && element.duration > 0) {
        setDuration(element.duration);
      }
    };

    const applyResume = () => {
      if (resumeApplied.current) return;
      const target = resumeTarget.current;
      if (target == null) return;
      if (!Number.isFinite(element.duration) || element.duration <= 0) return;
      resumeApplied.current = true;
      const position = Math.min(target, Math.max(0, element.duration - 1));
      element.currentTime = position;
      setCurrent(position);
      if (wasPlayingRef.current) {
        wasPlayingRef.current = false;
        void element.play().catch(() => undefined);
      }
    };

    const persist = () => {
      if (Number.isFinite(element.duration) && element.duration > 0) {
        saveProgress(video.id, element.currentTime, element.duration);
      }
    };

    let lastSaved = Date.now();

    const syncBuffered = () => {
      const ranges = element.buffered;
      if (ranges.length > 0) {
        setBuffered(ranges.end(ranges.length - 1));
      }
    };

    const onPlay = () => {
      startedRef.current = true;
      setPlaying(true);
      setEnded(false);
      revealControls();
    };
    const onPause = () => {
      stopHoldSpeed();
      setPlaying(false);
      setControlsVisible(true);
      clearHideTimer();
      persist();
    };
    const onTimeUpdate = () => {
      setCurrent(element.currentTime);
      syncBuffered();
      if (!element.paused) {
        const now = Date.now();
        if (now - lastSaved >= 5000) {
          lastSaved = now;
          persist();
        }
      }
    };
    const onWaiting = () => setWaiting(true);
    const onPlaying = () => {
      setWaiting(false);
    };
    const onCanPlay = () => {
      setWaiting(false);
      syncDuration();
      applyResume();
    };
    const onEnded = () => {
      stopHoldSpeed();
      setEnded(true);
      setPlaying(false);
      setControlsVisible(true);
      clearHideTimer();
      // A finished video starts from the top next time.
      if (Number.isFinite(element.duration) && element.duration > 0) {
        saveProgress(video.id, element.duration, element.duration);
      }
      setShowResume(false);
    };
    const onVolume = () => {
      setVolume(element.volume);
      setMuted(element.muted);
      if (!element.muted && element.volume > 0) lastVolumeRef.current = element.volume;
    };
    const onError = () => {
      if (stream.mode === 'progressive' && element.error) {
        setError(t('player.errorMedia'));
        setWaiting(false);
      }
    };

    element.addEventListener('loadedmetadata', syncDuration);
    element.addEventListener('loadedmetadata', applyResume);
    element.addEventListener('durationchange', syncDuration);
    element.addEventListener('progress', syncBuffered);
    element.addEventListener('play', onPlay);
    element.addEventListener('pause', onPause);
    element.addEventListener('timeupdate', onTimeUpdate);
    element.addEventListener('waiting', onWaiting);
    element.addEventListener('playing', onPlaying);
    element.addEventListener('canplay', onCanPlay);
    element.addEventListener('ended', onEnded);
    element.addEventListener('volumechange', onVolume);
    element.addEventListener('error', onError);

    return () => {
      element.removeEventListener('loadedmetadata', syncDuration);
      element.removeEventListener('loadedmetadata', applyResume);
      element.removeEventListener('durationchange', syncDuration);
      element.removeEventListener('progress', syncBuffered);
      element.removeEventListener('play', onPlay);
      element.removeEventListener('pause', onPause);
      element.removeEventListener('timeupdate', onTimeUpdate);
      element.removeEventListener('waiting', onWaiting);
      element.removeEventListener('playing', onPlaying);
      element.removeEventListener('canplay', onCanPlay);
      element.removeEventListener('ended', onEnded);
      element.removeEventListener('volumechange', onVolume);
      element.removeEventListener('error', onError);
    };
  }, [clearHideTimer, revealControls, stopHoldSpeed, stream.mode, t, video.id]);

  // Native audio can outlive the PiP task. When the app reopens on this video,
  // wait until the media element can play, then take the stream back from the
  // native player at the same position and keep its play/pause state.
  useEffect(() => {
    if (!restoredSession || !isNative()) return;
    const element = videoRef.current;
    if (!element) return;
    let cancelled = false;

    const takeBack = () => {
      if (cancelled || takeoverStartedRef.current) return;
      if (!videoRef.current) return;
      takeoverStartedRef.current = true;
      resumeApplied.current = true;
      resumeTarget.current = null;
      setShowResume(false);
      void takeoverNativePlayback()
        .then((result) => {
          clearRestoredNativeSession();
          if (cancelled) {
            void setNativePlaybackState({ playing: false }).catch(() => undefined);
            return;
          }
          const target = videoRef.current;
          if (!target) return;
          const rawPosition = result.active
            ? result.positionSeconds
            : restoredSession.positionSeconds;
          const safeRaw = Number.isFinite(rawPosition) && rawPosition > 0 ? rawPosition : 0;
          const mediaDuration =
            Number.isFinite(target.duration) && target.duration > 0
              ? target.duration
              : Math.max(restoredSession.durationSeconds, 0);
          const position =
            mediaDuration > 0 ? Math.min(safeRaw, Math.max(0, mediaDuration - 0.25)) : safeRaw;
          startedRef.current = true;
          resumeApplied.current = true;
          resumeTarget.current = null;
          target.currentTime = position;
          setCurrent(position);
          if (result.active && result.playing) {
            setPlaying(true);
            void target.play().catch(() => {
              setPlaying(false);
              void setNativePlaybackState({ playing: false }).catch(() => undefined);
            });
          } else {
            setPlaying(false);
            void setNativePlaybackState({ playing: false }).catch(() => undefined);
          }
        })
        .catch(() => {
          clearRestoredNativeSession();
          void setNativePlaybackState({ playing: false }).catch(() => undefined);
          if (cancelled) return;
          const target = videoRef.current;
          if (!target) return;
          // Native takeover failed; keep the position as a paused fallback.
          const fallback = restoredSession.positionSeconds;
          if (Number.isFinite(fallback) && fallback > 0) {
            const mediaDuration =
              Number.isFinite(target.duration) && target.duration > 0 ? target.duration : fallback;
            const position = Math.min(fallback, Math.max(0, mediaDuration - 0.25));
            target.currentTime = position;
            setCurrent(position);
          }
        });
    };

    if (element.readyState >= 3) {
      takeBack();
      return () => {
        cancelled = true;
      };
    }
    element.addEventListener('canplay', takeBack);
    return () => {
      cancelled = true;
      element.removeEventListener('canplay', takeBack);
    };
  }, [restoredSession]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const close = () => {
      setSettingsOpen(false);
      setSettingsView('main');
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!settingsMenuRef.current?.contains(event.target as Node)) close();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [settingsOpen]);

  // Move focus into the settings list (or to the active option in a submenu).
  useEffect(() => {
    if (!settingsOpen) return;
    const timer = window.setTimeout(() => {
      const list = settingsListRef.current;
      if (!list) return;
      const checked = list.querySelector<HTMLElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      );
      const first = list.querySelector<HTMLElement>('.player-menu-row');
      (settingsView === 'main' ? first : (checked ?? first))?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [settingsOpen, settingsView]);

  // Restore the saved listening level once the media element exists.
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const saved = readStoredVolume();
    if (saved == null) return;
    element.volume = saved;
    element.muted = saved === 0;
    if (saved > 0) lastVolumeRef.current = saved;
  }, []);

  useEffect(() => {
    const element = videoRef.current;
    if (element) element.playbackRate = playbackRateFor(speed, holdActiveRef.current);
  }, [speed]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const enter = () => setPipActive(true);
    const leave = () => setPipActive(false);
    element.addEventListener('enterpictureinpicture', enter);
    element.addEventListener('leavepictureinpicture', leave);
    return () => {
      element.removeEventListener('enterpictureinpicture', enter);
      element.removeEventListener('leavepictureinpicture', leave);
    };
  }, []);

  // Native <track> elements need the mode set after React has rendered them.
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const list = element.textTracks;
    for (let index = 0; index < list.length; index += 1) {
      const track = list[index];
      if (!track) continue;
      track.mode = subtitle != null && track.language === subtitle ? 'showing' : 'disabled';
    }
  }, [subtitle]);

  // A caption track can fail (expired URL, upstream throttling). Say so once
  // instead of leaving the viewer wondering why nothing appears.
  useEffect(() => {
    if (!subtitleFailed) return;
    const timer = window.setTimeout(() => setSubtitleFailed(false), 6000);
    return () => window.clearTimeout(timer);
  }, [subtitleFailed]);

  useEffect(() => {
    return () => {
      clearHideTimer();
      if (clickTimer.current != null) window.clearTimeout(clickTimer.current);
      if (holdTimer.current != null) window.clearTimeout(holdTimer.current);
      if (seekFeedbackTimer.current != null) {
        window.clearTimeout(seekFeedbackTimer.current);
      }
    };
  }, [clearHideTimer]);

  // Leaving the page, backgrounding the app, or switching tabs must not lose
  // the last few seconds before the next periodic save.
  useEffect(() => {
    const save = () => {
      if (!startedRef.current) return;
      if (durationRef.current > 0) {
        saveProgress(video.id, currentRef.current, durationRef.current);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save();
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      save();
    };
  }, [video.id]);

  // Background playback off: leaving the app pauses the video instead of
  // letting the WebView soundtrack keep going without a PiP window.
  useEffect(() => {
    if (!isNative() || settings.backgroundPlay || settings.musicMode) return;
    return onNativeAppBackground(() => {
      const element = videoRef.current;
      if (element && !element.paused) element.pause();
    });
  }, [settings.backgroundPlay, settings.musicMode]);

  const restart = useCallback(() => {
    const element = videoRef.current;
    resumeTarget.current = null;
    resumeApplied.current = true;
    if (element) element.currentTime = 0;
    setCurrent(0);
    setEnded(false);
    setShowResume(false);
    saveProgress(video.id, 0, duration > 0 ? duration : null);
  }, [duration, video.id]);

  const togglePlay = useCallback(() => {
    const element = videoRef.current;
    if (!element) return;

    if (element.paused || element.ended) {
      if (element.ended || (duration > 0 && element.currentTime >= duration - 0.25)) {
        element.currentTime = 0;
      }
      void element.play().catch(() => {
        setError(t('player.errorBlocked'));
      });
    } else {
      element.pause();
    }
  }, [duration, t]);

  const applyQuality = useCallback(
    (value: number | 'auto') => {
      setQuality(value);
      setSettingsView('main');
      revealControls();

      const player = playerRef.current;
      if (!player) return;

      player.updateSettings({
        streaming: { abr: { autoSwitchBitrate: { video: value === 'auto' } } },
      });

      if (value !== 'auto') {
        try {
          player.setRepresentationForTypeById('video', `v${value}`, true);
        } catch {
          // The player may not have initialized the stream yet; auto continues.
        }
      }
    },
    [revealControls],
  );

  const seekTo = useCallback(
    (seconds: number) => {
      const element = videoRef.current;
      if (!element || duration <= 0) return;
      const next = Math.min(Math.max(seconds, 0), duration);
      element.currentTime = next;
      setCurrent(next);
    },
    [duration],
  );

  const ratioFromClientX = (clientX: number): number => {
    const bar = seekBarRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    if (rect.width === 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const seekFromClientX = (clientX: number) => {
    if (duration <= 0) return;
    seekTo(ratioFromClientX(clientX) * duration);
  };

  const onSeekPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointers have no capture target.
    }
    setDragging(true);
    setSeekHover(ratioFromClientX(event.clientX));
    seekFromClientX(event.clientX);
  };

  const onSeekPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const ratio = ratioFromClientX(event.clientX);
    setSeekHover(ratio);
    if (!dragging) return;
    if (duration > 0) seekTo(ratio * duration);
  };

  const endSeek = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
    if (event.pointerType !== 'mouse') setSeekHover(null);
  };

  const exitFullscreen = useCallback(async () => {
    if (isNative()) {
      try {
        await setNativeFullscreen(false);
      } catch {
        // The activity may already be gone; local state still resets.
      }
      setNativeFs(false);
      setControlsVisible(true);
      return;
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      // Browser refused exit; nothing else to do.
    }
  }, []);
  exitFullscreenRef.current = exitFullscreen;

  const toggleFullscreen = useCallback(async () => {
    if (isNative()) {
      if (nativeFs) {
        await exitFullscreen();
        return;
      }
      try {
        // Default entry is landscape; portrait is one rotate tap away.
        await setNativeFullscreen(true, fullscreenOrientation);
        setNativeFs(true);
        revealControls();
      } catch {
        // Refused by the system; stay inline.
      }
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // Fullscreen can be rejected (for example on some iOS browsers).
    }
  }, [exitFullscreen, fullscreenOrientation, nativeFs, revealControls]);

  const rotateFullscreen = useCallback(async () => {
    const next: FullscreenOrientation =
      fullscreenOrientation === 'landscape' ? 'portrait' : 'landscape';
    setFullscreenOrientation(next);
    if (!nativeFs) return;
    try {
      await setNativeFullscreen(true, next);
      revealControls();
    } catch {
      // Orientation request refused; fullscreen stays as it is.
    }
  }, [fullscreenOrientation, nativeFs, revealControls]);

  /** Touch tap on the video surface only shows/hides chrome; never pauses. */
  const toggleControls = useCallback(() => {
    clearHideTimer();
    if (controlsVisibleRef.current) {
      setControlsVisible(false);
      return;
    }
    setControlsVisible(true);
    const element = videoRef.current;
    if (element && !element.paused) {
      hideTimer.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, HIDE_DELAY_MS);
    }
  }, [clearHideTimer]);

  const seekBy = useCallback((delta: number) => {
    const element = videoRef.current;
    if (!element) return;
    const total =
      Number.isFinite(element.duration) && element.duration > 0
        ? element.duration
        : durationRef.current;
    if (!Number.isFinite(total) || total <= 0) return;
    const next = clampSeekTarget(element.currentTime, delta, total);
    element.currentTime = next;
    setCurrent(next);
  }, []);

  const showSeekFeedback = useCallback((delta: number) => {
    if (seekFeedbackTimer.current != null) {
      window.clearTimeout(seekFeedbackTimer.current);
    }
    seekFeedbackKeyRef.current += 1;
    setSeekFeedback({ delta, key: seekFeedbackKeyRef.current });
    seekFeedbackTimer.current = window.setTimeout(() => {
      seekFeedbackTimer.current = null;
      setSeekFeedback(null);
    }, 700);
  }, []);

  const startSurfaceHold = (event: ReactPointerEvent<HTMLVideoElement>) => {
    if (event.isPrimary === false) return;
    lastPointerTypeRef.current = event.pointerType || 'mouse';
    suppressClickRef.current = false;
    if (holdTimer.current != null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    holdPointerRef.current = null;
    const element = videoRef.current;
    if (!element || element.paused || element.ended || waiting || error) return;
    holdPointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      const current = videoRef.current;
      if (!current || current.paused || current.ended) return;
      if (clickTimer.current != null) {
        window.clearTimeout(clickTimer.current);
        clickTimer.current = null;
      }
      lastClickRef.current = null;
      holdActiveRef.current = true;
      suppressClickRef.current = true;
      setBoosting(true);
      current.playbackRate = playbackRateFor(speedRef.current, true);
    }, HOLD_DELAY_MS);
  };

  const moveSurfaceHold = (event: ReactPointerEvent<HTMLVideoElement>) => {
    if (event.isPrimary === false) return;
    const hold = holdPointerRef.current;
    if (!hold || hold.id !== event.pointerId || holdActiveRef.current) return;
    const distance = Math.hypot(event.clientX - hold.x, event.clientY - hold.y);
    if (distance > HOLD_MOVE_TOLERANCE_PX) {
      if (holdTimer.current != null) {
        window.clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }
      holdPointerRef.current = null;
    }
  };

  const endSurfaceHold = (event: ReactPointerEvent<HTMLVideoElement>) => {
    if (event.isPrimary === false) return;
    stopHoldSpeed(true);
  };

  const onSurfaceClick = (event: ReactMouseEvent<HTMLVideoElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      lastClickRef.current = null;
      return;
    }
    if (holdActiveRef.current) return;
    const pointerType = lastPointerTypeRef.current || 'mouse';
    const now = Date.now();
    if (isDoubleTap(lastClickRef.current, now, pointerType)) {
      if (clickTimer.current != null) {
        window.clearTimeout(clickTimer.current);
        clickTimer.current = null;
      }
      lastClickRef.current = null;
      const rect = event.currentTarget.getBoundingClientRect();
      const direction = seekDirectionFromX(event.clientX, rect.left, rect.width);
      const delta = direction * SEEK_STEP_SECONDS;
      seekBy(delta);
      showSeekFeedback(delta);
      return;
    }
    lastClickRef.current = { time: now, pointerType };
    if (clickTimer.current != null) window.clearTimeout(clickTimer.current);
    // Wait briefly to tell a single click/tap from a double click/tap.
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null;
      lastClickRef.current = null;
      if (pointerType === 'mouse') togglePlay();
      else toggleControls();
    }, doubleTapWindowFor(pointerType));
  };

  const volumeLabel = useMemo(() => {
    if (muted || volume === 0) return t('player.unmute');
    return t('player.mute');
  }, [muted, volume, t]);

  const playLabel = ended ? t('player.replay') : t('player.play');

  const applyVolume = (value: number) => {
    const element = videoRef.current;
    if (!element) return;
    const clamped = Math.min(1, Math.max(0, value));
    element.volume = clamped;
    element.muted = clamped === 0;
    if (clamped > 0) lastVolumeRef.current = clamped;
    saveVolume(clamped);
  };

  const toggleMute = useCallback(() => {
    const element = videoRef.current;
    if (!element) return;
    if (element.muted || element.volume === 0) {
      element.muted = false;
      if (element.volume === 0) {
        element.volume = lastVolumeRef.current > 0 ? lastVolumeRef.current : 0.5;
      }
    } else {
      lastVolumeRef.current = element.volume;
      element.muted = true;
    }
  }, []);

  const volumeFromPointer = (event: ReactPointerEvent<HTMLDivElement>): number | null => {
    const track = event.currentTarget.querySelector<HTMLElement>('.volume-track');
    const rect = (track ?? event.currentTarget).getBoundingClientRect();
    if (rect.width === 0) return null;
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  };

  const closeSettings = useCallback((restoreFocus = false) => {
    setSettingsOpen(false);
    setSettingsView('main');
    if (restoreFocus) {
      window.setTimeout(() => gearRef.current?.focus(), 0);
    }
  }, []);

  // Android back closes the open player menu before it can leave the page.
  useEffect(() => {
    if (!isNative() || !settingsOpen) return;
    return onNativeBack(() => {
      closeSettings(true);
      return true;
    });
  }, [settingsOpen, closeSettings]);

  const changeSpeed = (value: number) => {
    setSpeed(value);
    const element = videoRef.current;
    if (element) element.playbackRate = playbackRateFor(value, holdActiveRef.current);
    setSettingsView('main');
  };

  const pipSupported = typeof document !== 'undefined' && document.pictureInPictureEnabled;
  const isFullscreen = isNative() ? nativeFs : fullscreen;
  const currentSubtitleLabel = activeSubtitle
    ? subtitleName(activeSubtitle)
    : t('player.subtitlesOff');
  const currentQualityLabel = quality === 'auto' ? t('player.auto') : `${quality}p`;
  const submenuTitle =
    settingsView === 'subtitles'
      ? t('player.subtitles')
      : settingsView === 'audio'
        ? t('watch.audioLabel')
        : settingsView === 'quality'
          ? t('player.quality')
          : settingsView === 'speed'
            ? t('player.speed')
            : t('player.settings');
  const togglePip = async () => {
    const element = videoRef.current;
    if (!element || !pipSupported) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await element.requestPictureInPicture();
    } catch {
      // Browsers can refuse PiP outside a user gesture or for protected media.
    }
  };

  const onSettingsKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (settingsView !== 'main') setSettingsView('main');
      else closeSettings(true);
      return;
    }
    if (event.key === 'ArrowLeft' && settingsView !== 'main') {
      event.preventDefault();
      setSettingsView('main');
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>('.player-menu-row'),
      );
      if (items.length === 0) return;
      event.preventDefault();
      const index = items.indexOf(document.activeElement as HTMLElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next =
        index < 0
          ? step > 0
            ? 0
            : items.length - 1
          : (index + step + items.length) % items.length;
      items[next]?.focus();
    }
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.key === 'Escape' && isNative() && nativeFs) {
        event.preventDefault();
        void exitFullscreen();
        return;
      }
      const target = event.target;
      const interactive =
        target instanceof HTMLElement &&
        target.closest('button, a, [role="slider"], [role="menu"]') != null;
      switch (event.key) {
        case ' ':
        case 'k':
        case 'K':
          if (interactive) return;
          event.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          if (interactive) return;
          event.preventDefault();
          seekBy(-5);
          break;
        case 'ArrowRight':
          if (interactive) return;
          event.preventDefault();
          seekBy(5);
          break;
        case 'm':
        case 'M':
          if (interactive) return;
          event.preventDefault();
          toggleMute();
          break;
        case 'f':
        case 'F':
          if (interactive) return;
          event.preventDefault();
          void toggleFullscreen();
          break;
        default:
          return;
      }
      revealControls();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [exitFullscreen, nativeFs, revealControls, seekBy, toggleFullscreen, togglePlay, toggleMute]);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={t('player.region')}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the player captures keyboard shortcuts
      tabIndex={0}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse') revealControls();
      }}
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse') revealControls();
      }}
      className={cn(
        'murakebe-player group/player relative isolate aspect-video w-full overflow-hidden bg-black',
        'outline-none focus-visible:border-[rgba(20,184,166,0.6)]',
        nativeFs && 'player--native-fullscreen',
        settingsOpen && 'player--menu-open',
      )}
    >
      {/* biome-ignore lint/a11y/useMediaCaption: videos are watched without captions */}
      <video
        ref={videoRef}
        poster={video.thumbnail ?? undefined}
        playsInline
        preload="metadata"
        aria-label={video.title}
        className="h-full w-full bg-black object-contain"
        onPointerDown={startSurfaceHold}
        onPointerMove={moveSurfaceHold}
        onPointerUp={endSurfaceHold}
        onPointerCancel={endSurfaceHold}
        onPointerLeave={() => stopHoldSpeed(true)}
        onClick={onSurfaceClick}
        onDoubleClick={(event) => event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
      >
        {activeSubtitle ? (
          <track
            key={activeSubtitle.language}
            kind="subtitles"
            srcLang={activeSubtitle.language}
            label={subtitleName(activeSubtitle)}
            src={apiUrl(activeSubtitle.url)}
            default
            onError={() => setSubtitleFailed(true)}
          />
        ) : null}
      </video>

      {!inPip && waiting && !error ? (
        <div
          role="status"
          aria-label={t('player.loading')}
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/25"
        >
          <MurakebeLogo size={40} />
          <span className="nisbet-loader-bar" aria-hidden="true" />
        </div>
      ) : null}

      {!inPip && !waiting && !error && !settingsOpen && (!playing || controlsVisible) ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            togglePlay();
            revealControls();
          }}
          onPointerEnter={(event) => {
            if (event.pointerType !== 'mouse') return;
            overControlsRef.current = true;
            clearHideTimer();
          }}
          onPointerLeave={(event) => {
            if (event.pointerType !== 'mouse') return;
            overControlsRef.current = false;
            revealControls();
          }}
          aria-label={playing ? t('player.pause') : playLabel}
          className="player-play player-center-btn group/play z-30 grid place-items-center transition-colors duration-[var(--nb-dur-instant,120ms)]"
        >
          {playing ? (
            <Pause size={30} fill="currentColor" aria-hidden="true" />
          ) : (
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              style={{ marginInlineStart: 3 }}
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
      ) : null}

      {!inPip && seekFeedback ? (
        <div
          key={seekFeedback.key}
          role="status"
          aria-live="polite"
          className={cn(
            'player-seek-feedback pointer-events-none absolute inset-y-0 z-10 flex w-1/2 items-center justify-center',
            seekFeedback.delta < 0 ? 'left-0' : 'right-0',
          )}
        >
          <span className="player-seek-feedback-pill player-ctl flex items-center gap-2 bg-black/70 px-3.5 py-2 text-[13px] font-medium text-white backdrop-blur">
            {seekFeedback.delta < 0 ? (
              <RotateCcw size={17} aria-hidden="true" />
            ) : (
              <RotateCw size={17} aria-hidden="true" />
            )}
            <span className="tabular-nums">
              {seekFeedback.delta < 0
                ? t('player.seekBack', { seconds: Math.abs(seekFeedback.delta) })
                : t('player.seekForward', { seconds: Math.abs(seekFeedback.delta) })}
            </span>
          </span>
        </div>
      ) : null}

      {!inPip && boosting ? (
        <div
          role="status"
          aria-live="polite"
          className="player-hold-badge player-ctl pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-1.5 bg-black/75 px-3 py-1.5 text-[12px] font-semibold tabular-nums tracking-wide text-white backdrop-blur sm:top-4"
        >
          <FastForward size={14} fill="currentColor" aria-hidden="true" />
          {t('player.holdSpeed', { rate: HOLD_SPEED })}
        </div>
      ) : null}

      {!inPip && showResume && !error ? (
        <div className="absolute left-2.5 top-2.5 z-20 flex max-w-[calc(100%-1.25rem)] items-center gap-2 player-ctl border border-[rgba(197,168,98,0.35)] bg-black/70 px-3 py-1.5 text-[11px] text-white/85 backdrop-blur sm:left-3.5 sm:top-3.5">
          <RotateCcw size={12} className="shrink-0 text-[#C5A862]" aria-hidden="true" />
          <span className="truncate">
            {t('player.resumeNotice', { time: formatClock(resumeFrom ?? 0) })}
          </span>
          <button
            type="button"
            onClick={restart}
            className="player-ctl shrink-0 bg-white/10 px-2 py-0.5 text-[10.5px] font-medium text-[#C5A862] transition-colors hover:bg-white/20"
          >
            {t('player.restart')}
          </button>
        </div>
      ) : null}

      {!inPip && subtitleFailed ? (
        <div
          role="status"
          className="absolute bottom-16 right-2.5 z-20 max-w-[min(80%,320px)] player-menu px-3 py-1.5 text-[11px] leading-snug text-white/75 backdrop-blur sm:bottom-20 sm:right-3.5"
        >
          {t('player.subtitleError')}
        </div>
      ) : null}

      {!inPip && error ? (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center">
          <MurakebeLogo size={40} />
          <p
            style={{
              fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
              fontSize: 24,
              fontWeight: 600,
              letterSpacing: '-0.02em',
              lineHeight: 1.25,
              color: '#EFEBDB',
            }}
          >
            {t('player.errorTitle')}
          </p>
          <p className="max-w-md text-[12.5px] leading-relaxed text-white/55">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAttempt((value) => value + 1);
            }}
            className="mt-2 nisbet-btn nisbet-btn--primary"
          >
            {t('player.errorReload')}
          </button>
        </div>
      ) : null}

      {!inPip ? (
        <div
          onPointerEnter={(event) => {
            if (event.pointerType !== 'mouse') return;
            overControlsRef.current = true;
            clearHideTimer();
            setControlsVisible(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType !== 'mouse') return;
            overControlsRef.current = false;
            revealControls();
          }}
          className={cn(
            'player-chrome absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2.5 pb-2 pt-12 transition-opacity duration-200 sm:px-4 sm:pb-3 sm:pt-16',
            controlsVisible || settingsOpen || dragging
              ? 'opacity-100'
              : 'pointer-events-none opacity-0',
          )}
        >
          <div
            ref={seekBarRef}
            role="slider"
            tabIndex={0}
            aria-label={t('player.seek')}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(current)}
            aria-valuetext={t('player.seekValue', {
              current: formatClock(current),
              total: formatClock(duration),
            })}
            onPointerDown={onSeekPointerDown}
            onPointerMove={onSeekPointerMove}
            onPointerUp={endSeek}
            onPointerCancel={endSeek}
            onPointerLeave={() => {
              if (!dragging) setSeekHover(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') {
                event.preventDefault();
                seekTo(current - 5);
              } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                seekTo(current + 5);
              } else if (event.key === 'Home') {
                event.preventDefault();
                seekTo(0);
              } else if (event.key === 'End') {
                event.preventDefault();
                seekTo(duration);
              }
            }}
            className="player-seek group/seek relative flex h-5 w-full cursor-pointer touch-none items-center"
          >
            {seekHover != null && duration > 0 ? (
              <span
                className="player-seek-tip"
                aria-hidden="true"
                style={{ left: `${Math.min(92, Math.max(8, seekHover * 100))}%` }}
              >
                {formatClock(seekHover * duration)}
              </span>
            ) : null}
            <div className="relative h-[3px] w-full overflow-visible bg-white/20">
              <div
                className="absolute inset-y-0 left-0 bg-white/30"
                style={{ width: `${bufferedRatio * 100}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#14B8A6]"
                style={{ width: `${progress * 100}%` }}
              />
              <div
                className={cn(
                  'absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 player-knob bg-[#14B8A6] shadow-[0_0_0_3px_rgb(0_0_0/0.25)] transition-transform',
                  dragging
                    ? 'opacity-100 scale-110'
                    : 'opacity-0 scale-100 group-hover/seek:opacity-100',
                )}
                style={{ left: `${progress * 100}%` }}
              />
            </div>
          </div>

          <div className="player-controls mt-1.5 flex items-center gap-1.5 text-white sm:gap-2.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? t('player.pause') : playLabel}
              className="player-ctl-btn grid place-items-center player-ctl text-white/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              {playing ? (
                <Pause size={17} fill="currentColor" aria-hidden="true" />
              ) : (
                <Play size={17} fill="currentColor" className="ml-0.5" aria-hidden="true" />
              )}
            </button>

            <span className="select-none text-[11px] tabular-nums tracking-wide text-white/75">
              {formatClock(current)} <span className="mx-0.5 text-white/35">/</span>{' '}
              {formatClock(duration)}
            </span>

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={volumeLabel}
                className="player-ctl-btn grid place-items-center player-ctl text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX size={17} aria-hidden="true" />
                ) : (
                  <Volume2 size={17} aria-hidden="true" />
                )}
              </button>

              <div
                role="slider"
                aria-label={t('player.volume')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((muted ? 0 : volume) * 100)}
                tabIndex={0}
                className="volume-slider"
                onPointerDown={(event) => {
                  const next = volumeFromPointer(event);
                  if (next == null) return;
                  applyVolume(next);
                  try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                  } catch {
                    // Synthetic pointers have no capture target.
                  }
                }}
                onPointerMove={(event) => {
                  if (event.buttons !== 1) return;
                  const next = volumeFromPointer(event);
                  if (next != null) applyVolume(next);
                }}
                onKeyDown={(event) => {
                  const current = muted ? 0 : volume;
                  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    applyVolume(current + 0.1);
                  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                    event.preventDefault();
                    applyVolume(current - 0.1);
                  } else if (event.key === 'Home') {
                    event.preventDefault();
                    applyVolume(0);
                  } else if (event.key === 'End') {
                    event.preventDefault();
                    applyVolume(1);
                  }
                }}
              >
                <span className="volume-track">
                  <span
                    className="volume-fill"
                    style={{ width: `${(muted ? 0 : volume) * 100}%` }}
                  />
                  <span
                    className="volume-knob"
                    style={{ left: `${(muted ? 0 : volume) * 100}%` }}
                  />
                </span>
              </div>

              <div ref={settingsMenuRef} className="relative">
                <button
                  ref={gearRef}
                  type="button"
                  onClick={() => {
                    if (settingsOpen) {
                      closeSettings();
                    } else {
                      setSettingsView('main');
                      setSettingsOpen(true);
                    }
                    revealControls();
                  }}
                  aria-label={t('player.settings')}
                  aria-haspopup="menu"
                  aria-expanded={settingsOpen}
                  className={cn(
                    'player-ctl-btn grid place-items-center player-ctl transition-colors',
                    settingsOpen
                      ? 'bg-white/15 text-white'
                      : 'text-white/85 hover:bg-white/10 hover:text-white',
                  )}
                >
                  <SettingsIcon size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>

                {settingsOpen ? (
                  <>
                    <div
                      className="player-settings-backdrop"
                      aria-hidden="true"
                      onClick={() => closeSettings()}
                    />
                    <div
                      role="menu"
                      aria-label={t('player.settings')}
                      onKeyDown={onSettingsKeyDown}
                      className="player-menu player-settings absolute bottom-full right-0 z-40 mb-2"
                    >
                      {settingsView !== 'main' ? (
                        <div className="player-settings-head">
                          <button
                            type="button"
                            className="player-settings-back"
                            aria-label={t('player.back')}
                            onClick={() => setSettingsView('main')}
                          >
                            <ChevronLeft size={17} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <p className="player-settings-title">{submenuTitle}</p>
                        </div>
                      ) : null}

                      <div
                        key={settingsView}
                        ref={settingsListRef}
                        className="player-settings-view"
                      >
                        {settingsView === 'main' ? (
                          <>
                            {subtitles.length > 0 ? (
                              <button
                                type="button"
                                role="menuitem"
                                aria-haspopup="menu"
                                className="player-menu-row"
                                onClick={() => setSettingsView('subtitles')}
                              >
                                <span
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}
                                >
                                  <Captions
                                    size={15}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                    style={{ color: '#C5A862' }}
                                  />
                                  {t('player.subtitles')}
                                </span>
                                <span className="player-menu-meta">
                                  <span>{currentSubtitleLabel}</span>
                                  <ChevronRight size={14} aria-hidden="true" />
                                </span>
                              </button>
                            ) : null}

                            {audioTracks.length > 1 ? (
                              <button
                                type="button"
                                role="menuitem"
                                aria-haspopup="menu"
                                className="player-menu-row"
                                onClick={() => setSettingsView('audio')}
                              >
                                <span
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}
                                >
                                  <Volume2
                                    size={15}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                    style={{ color: '#C5A862' }}
                                  />
                                  {t('watch.audioLabel')}
                                </span>
                                <span className="player-menu-meta">
                                  <span>{currentAudio ? audioName(currentAudio) : ''}</span>
                                  <ChevronRight size={14} aria-hidden="true" />
                                </span>
                              </button>
                            ) : null}

                            {qualities.length > 0 ? (
                              <button
                                type="button"
                                role="menuitem"
                                aria-haspopup="menu"
                                className="player-menu-row"
                                onClick={() => setSettingsView('quality')}
                              >
                                <span
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}
                                >
                                  <SlidersHorizontal
                                    size={15}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                    style={{ color: '#C5A862' }}
                                  />
                                  {t('player.quality')}
                                </span>
                                <span className="player-menu-meta">
                                  <span>{currentQualityLabel}</span>
                                  <ChevronRight size={14} aria-hidden="true" />
                                </span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              role="menuitem"
                              aria-haspopup="menu"
                              className="player-menu-row"
                              onClick={() => setSettingsView('speed')}
                            >
                              <span
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}
                              >
                                <Gauge
                                  size={15}
                                  strokeWidth={1.8}
                                  aria-hidden="true"
                                  style={{ color: '#C5A862' }}
                                />
                                {t('player.speed')}
                              </span>
                              <span className="player-menu-meta">
                                <span>{speed}x</span>
                                <ChevronRight size={14} aria-hidden="true" />
                              </span>
                            </button>

                            <button
                              type="button"
                              role="menuitemcheckbox"
                              aria-checked={settings.musicMode}
                              className="player-menu-row"
                              onClick={() => updateSettings({ musicMode: !settings.musicMode })}
                            >
                              <span
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}
                              >
                                <Music
                                  size={15}
                                  strokeWidth={1.8}
                                  aria-hidden="true"
                                  style={{ color: '#C5A862' }}
                                />
                                {t('player.musicMode')}
                              </span>
                              <span className="player-menu-meta">
                                <span>
                                  {settings.musicMode
                                    ? t('settings.stateOn')
                                    : t('settings.stateOff')}
                                </span>
                                {settings.musicMode ? (
                                  <Check
                                    size={14}
                                    strokeWidth={2.2}
                                    className="player-menu-check"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </span>
                            </button>
                          </>
                        ) : settingsView === 'subtitles' ? (
                          <>
                            <button
                              type="button"
                              role="menuitemradio"
                              aria-checked={subtitle == null}
                              className="player-menu-row"
                              onClick={() => {
                                setSubtitle(null);
                                setSubtitleFailed(false);
                                setSettingsView('main');
                              }}
                            >
                              <span>{t('player.subtitlesOff')}</span>
                              {subtitle == null ? (
                                <Check
                                  size={14}
                                  strokeWidth={2.2}
                                  className="player-menu-check"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                            {subtitles.map((track) => {
                              const active = subtitle === track.language;
                              return (
                                <button
                                  key={track.language}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={active}
                                  className="player-menu-row"
                                  onClick={() => {
                                    setSubtitle(track.language);
                                    setSubtitleFailed(false);
                                    setSettingsView('main');
                                  }}
                                >
                                  <span className="truncate">{subtitleName(track)}</span>
                                  {active ? (
                                    <Check
                                      size={14}
                                      strokeWidth={2.2}
                                      className="player-menu-check"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </button>
                              );
                            })}
                          </>
                        ) : settingsView === 'audio' ? (
                          audioTracks.map((track) => {
                            const active = currentAudio?.id === track.id;
                            return (
                              <button
                                key={track.id}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                className="player-menu-row"
                                onClick={() => {
                                  onAudioSelect?.(track.original ? null : track.id);
                                  closeSettings();
                                }}
                              >
                                <span className="truncate">{audioName(track)}</span>
                                {active ? (
                                  <Check
                                    size={14}
                                    strokeWidth={2.2}
                                    className="player-menu-check"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </button>
                            );
                          })
                        ) : settingsView === 'quality' ? (
                          [
                            { label: t('player.auto'), value: 'auto' as const },
                            ...qualities.map((option) => ({
                              label: `${option.height}p`,
                              value: option.height as number,
                            })),
                          ].map((option) => {
                            const active = quality === option.value;
                            return (
                              <button
                                key={String(option.value)}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                className="player-menu-row"
                                onClick={() => applyQuality(option.value)}
                              >
                                <span>{option.label}</span>
                                {active ? (
                                  <Check
                                    size={14}
                                    strokeWidth={2.2}
                                    className="player-menu-check"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </button>
                            );
                          })
                        ) : (
                          PLAYBACK_SPEEDS.map((value) => {
                            const active = Math.abs(speed - value) < 0.001;
                            return (
                              <button
                                key={value}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                className="player-menu-row"
                                onClick={() => changeSpeed(value)}
                              >
                                <span>{value}x</span>
                                {active ? (
                                  <Check
                                    size={14}
                                    strokeWidth={2.2}
                                    className="player-menu-check"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              {pipSupported && !isNative() ? (
                <button
                  type="button"
                  onClick={() => void togglePip()}
                  aria-label={pipActive ? t('player.exitPip') : t('player.pip')}
                  aria-pressed={pipActive}
                  className="player-pip player-ctl-btn grid place-items-center player-ctl text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <PictureInPicture2 size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              ) : null}

              {isNative() && nativeFs ? (
                <button
                  type="button"
                  onClick={() => void rotateFullscreen()}
                  aria-label={
                    fullscreenOrientation === 'landscape'
                      ? t('player.rotatePortrait')
                      : t('player.rotateLandscape')
                  }
                  title={
                    fullscreenOrientation === 'landscape'
                      ? t('player.rotatePortrait')
                      : t('player.rotateLandscape')
                  }
                  className="player-ctl-btn grid place-items-center player-ctl text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RotateCw size={17} aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? t('player.exitFullscreen') : t('player.fullscreen')}
                className="player-ctl-btn grid place-items-center player-ctl text-white/85 transition-colors hover:bg-white/10 hover:text-white"
              >
                {isFullscreen ? (
                  <Minimize size={17} aria-hidden="true" />
                ) : (
                  <Maximize size={17} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
