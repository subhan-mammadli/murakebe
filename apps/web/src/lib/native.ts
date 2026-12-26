import { App } from '@capacitor/app';
import {
  Capacitor,
  type PluginListenerHandle,
  registerPlugin,
  SystemBars,
  SystemBarsStyle,
} from '@capacitor/core';

import {
  type NativePlaybackSession,
  type NativePlaybackTakeover,
  parseNativePlaybackSession,
  restoreWatchPath,
} from '@/lib/playback-session';

export type { NativePlaybackSession, NativePlaybackTakeover } from '@/lib/playback-session';

export type ThemeMode = 'dark' | 'light';

/** Matches PlaybackState.kt on Android. */
export interface NativePlaybackState {
  /** Actually playing right now AND allowed to continue in the background. */
  playing: boolean;
  title?: string;
  kind?: 'video' | 'audio';
  /** Audio-only background mode: no PiP, screen may sleep, lock-screen controls stay. */
  musicMode?: boolean;
  /** Keep a paused music-mode media session resumable from lock screen/headset. */
  session?: boolean;
  channel?: string;
  positionSeconds?: number;
  durationSeconds?: number;
  videoWidth?: number;
  videoHeight?: number;
  /** Loopback audio-only URL used if the PiP window is closed while playing. */
  audioUrl?: string | undefined;
  /** Video id and selected audio track, used to restore the player after PiP close. */
  videoId?: string;
  audioId?: string | null;
}

export interface InAppBrowserOptions {
  url: string;
  background?: string | undefined;
  surface?: string | undefined;
  surfaceText?: string | undefined;
  text?: string | undefined;
  muted?: string | undefined;
  line?: string | undefined;
  dark?: boolean | undefined;
  back?: string | undefined;
  close?: string | undefined;
  retry?: string | undefined;
  errorTitle?: string | undefined;
  errorBody?: string | undefined;
}

export type FullscreenOrientation = 'landscape' | 'portrait';

export interface NativeMediaCommand {
  command: string;
  /** Seconds; present for `seek` commands from lock-screen scrubbing. */
  position?: number;
}

export interface NativeDownloadOptions {
  id: string;
  kind: 'mp4' | 'mp3';
  height?: number;
  bitrate?: number;
  /** Chosen audio track id (dubbing/original); the original is the default. */
  audio?: string;
  /** Encoded parent rules; the plugin checks metadata before resolving a source. */
  blockHeader?: string;
  /** Encoded parent-chosen channel ids; checked before resolving a source. */
  blockedChannelsHeader?: string;
}

export interface NativeExternalDownloadOptions {
  id: string;
  url: string;
  kind: 'mp4' | 'mp3';
  bitrate?: number;
  blockHeader?: string;
  blockedChannelsHeader?: string;
}

export interface NativeDownloadResult {
  filename: string;
  location: string;
}

export interface NativeDownloadProgress {
  id: string;
  kind: 'mp4' | 'mp3';
  phase: 'preparing' | 'downloading' | 'converting';
  received: number;
  total: number;
}

export interface KidsChannel {
  id: string;
  name: string;
}

export type KidsRefreshStatus =
  'ok' | 'unpaired' | 'unauthorized' | 'network_error' | 'server_error' | 'not_configured';

export interface KidsRefreshResult {
  status: KidsRefreshStatus;
  familyName?: string | null;
  rules?: string[];
  channels?: KidsChannel[];
}

export interface KidsPairResult {
  ok: boolean;
  error?: string | null;
  message?: string | null;
  familyName?: string | null;
  rules?: string[];
  channels?: KidsChannel[];
}

interface MurakebeBridge {
  start(): Promise<{ port: number; baseUrl: string }>;
  download(options: NativeDownloadOptions): Promise<NativeDownloadResult>;
  downloadExternal(options: NativeExternalDownloadOptions): Promise<NativeDownloadResult>;
  cancelDownload(): Promise<void>;
  openLinkSettings(): Promise<void>;
  consumeSharedLink(): Promise<{ url: string | null }>;
  edition(): Promise<{ kids: boolean; version?: string; apiUrl?: string }>;
  refreshKidsConfig(): Promise<KidsRefreshResult>;
  pairKids(options: { code: string }): Promise<KidsPairResult>;
  consumePairingCode(): Promise<{ code: string | null }>;
  addListener(
    eventName: 'downloadProgress',
    listener: (progress: NativeDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pairingCode',
    listener: (event: { code: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pipChanged',
    listener: (event: { inPip: boolean }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'mediaCommand',
    listener: (event: NativeMediaCommand) => void,
  ): Promise<PluginListenerHandle>;
  setPlaybackState(options: NativePlaybackState): Promise<void>;
  playbackSession(): Promise<NativePlaybackSession>;
  takeoverNativePlayback(): Promise<NativePlaybackTakeover>;
  setFullscreen(options: {
    active: boolean;
    orientation?: FullscreenOrientation;
  }): Promise<{ fullscreen: boolean }>;
  openExternal(options: { url: string }): Promise<void>;
  openInAppBrowser(options: InAppBrowserOptions): Promise<{ closed: boolean }>;
}

const Murakebe = registerPlugin<MurakebeBridge>('Murakebe');

export interface NativeWebBundleStatus {
  embeddedVersion: number;
  activeVersion: number;
  activeVersionName: string | null;
  channel: 'stable' | 'beta';
  lastCheckedAt: number;
  lastError: string | null;
  updated?: boolean;
  upToDate?: boolean;
}

interface UpdaterBridge {
  canInstall(): Promise<{ canInstall: boolean }>;
  openInstallSettings(): Promise<void>;
  installUpdate(options: {
    url: string;
    version: string;
    sha256: string;
    size: number;
  }): Promise<{ started: boolean }>;
  webBundleStatus(): Promise<NativeWebBundleStatus>;
  checkWebBundle(): Promise<NativeWebBundleStatus>;
  setUpdateChannel(options: { channel: 'stable' | 'beta' }): Promise<NativeWebBundleStatus>;
  addListener(
    eventName: 'updateProgress',
    listener: (event: { version: string; received: number; total: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'updateReady',
    listener: (event: { version: string; path: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const Updater = registerPlugin<UpdaterBridge>('Updater');

let apiBase = '';
let kidsEdition = false;
let restoredSession: NativePlaybackSession | null = null;

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

/** True only inside the separately packaged Murakebe Kids APK. */
export function isKidsEdition(): boolean {
  return kidsEdition;
}

export function refreshKidsConfig(): Promise<KidsRefreshResult> {
  return Murakebe.refreshKidsConfig();
}

export function pairKids(code: string): Promise<KidsPairResult> {
  return Murakebe.pairKids({ code });
}

export function consumePairingCode(): Promise<{ code: string | null }> {
  return Murakebe.consumePairingCode();
}

export function onPairingCode(
  listener: (event: { code: string }) => void,
): Promise<PluginListenerHandle> {
  return Murakebe.addListener('pairingCode', listener);
}

/** Native picture-in-picture / music-mode playback state on Android. */
export function setNativePlaybackState(options: NativePlaybackState): Promise<void> {
  return Murakebe.setPlaybackState(options);
}

/** Native audio that survived a PiP-close handoff, if it belongs to this video. */
export function restoredSessionFor(videoId: string): NativePlaybackSession | null {
  if (!restoredSession || restoredSession.videoId !== videoId) return null;
  return restoredSession;
}

/** The reopened player has claimed the native session; do not restore it again. */
export function clearRestoredNativeSession(): void {
  restoredSession = null;
}

/** Ask the reopened player to take playback back from the native audio player. */
export function takeoverNativePlayback(): Promise<NativePlaybackTakeover> {
  return Murakebe.takeoverNativePlayback();
}

/**
 * Native Android fullscreen: immersive system bars and a requested
 * orientation (default landscape, portrait allowed). Resolves when applied.
 */
export function setNativeFullscreen(
  active: boolean,
  orientation: FullscreenOrientation = 'landscape',
): Promise<{ fullscreen: boolean }> {
  return Murakebe.setFullscreen({ active, orientation });
}

/** Open an http(s) URL in the system browser (fallback only). */
export function openExternalUrl(url: string): Promise<void> {
  return Murakebe.openExternal({ url });
}

/** Open an http(s) URL in murakebe's own WebView overlay (resolves on close). */
export function openInAppBrowser(options: InAppBrowserOptions): Promise<{ closed: boolean }> {
  return Murakebe.openInAppBrowser(options);
}

export function onNativePipChange(
  listener: (event: { inPip: boolean }) => void,
): Promise<PluginListenerHandle> {
  return Murakebe.addListener('pipChanged', listener);
}

/** Pause/play/seek actions from the Android media session and notification. */
export function onNativeMediaCommand(
  listener: (event: NativeMediaCommand) => void,
): Promise<PluginListenerHandle> {
  return Murakebe.addListener('mediaCommand', listener);
}

/** Self-update: Android installs only after its own confirmation screen. */
export function canInstallUpdate(): Promise<{ canInstall: boolean }> {
  return Updater.canInstall();
}

export function openInstallSettings(): Promise<void> {
  return Updater.openInstallSettings();
}

export function installUpdate(options: {
  url: string;
  version: string;
  sha256: string;
  size: number;
}): Promise<{ started: boolean }> {
  return Updater.installUpdate(options);
}

export function webBundleStatus(): Promise<NativeWebBundleStatus> {
  return Updater.webBundleStatus();
}

export function checkWebBundle(): Promise<NativeWebBundleStatus> {
  return Updater.checkWebBundle();
}

export function setNativeUpdateChannel(channel: 'stable' | 'beta'): Promise<NativeWebBundleStatus> {
  return Updater.setUpdateChannel({ channel });
}

export function onUpdateProgress(
  listener: (event: { version: string; received: number; total: number }) => void,
): Promise<PluginListenerHandle> {
  return Updater.addListener('updateProgress', listener);
}

export function onUpdateReady(
  listener: (event: { version: string; path: string }) => void,
): Promise<PluginListenerHandle> {
  return Updater.addListener('updateReady', listener);
}

export interface UpdateProgress {
  version: string;
  received: number;
  total: number;
}

/** Hand a download to the on-device renderer (see AndroidDownloader.kt). */
export function downloadNative(options: NativeDownloadOptions): Promise<NativeDownloadResult> {
  return Murakebe.download(options);
}

/** Download a TikTok/Instagram post on device (extractor + FFmpeg in the plugin). */
export function downloadExternalNative(
  options: NativeExternalDownloadOptions,
): Promise<NativeDownloadResult> {
  return Murakebe.downloadExternal(options);
}

export function cancelNativeDownload(): Promise<void> {
  return Murakebe.cancelDownload();
}

/** Open Android's "Open by default" screen for Murakebe (link handling). */
export function openLinkSettings(): Promise<void> {
  return Murakebe.openLinkSettings();
}

/** Read and clear a link that arrived through Android's share sheet. */
export function consumeSharedLink(): Promise<{ url: string | null }> {
  return Murakebe.consumeSharedLink();
}

export function onNativeDownloadProgress(
  listener: (progress: NativeDownloadProgress) => void,
): Promise<PluginListenerHandle> {
  return Murakebe.addListener('downloadProgress', listener);
}

/** Prefix a same-origin desktop path with the on-device server when running natively. */
export function apiUrl(path: string): string {
  if (!apiBase) return path;
  return path.startsWith('http') ? path : `${apiBase}${path}`;
}

export function syncStatusBar(theme: ThemeMode): void {
  if (!isNative()) return;
  void SystemBars.setStyle({
    style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
  }).catch(() => {
    /* the status bar is cosmetic; ignore failures */
  });
}

type NativeBackHandler = () => boolean;
const backHandlers = new Set<NativeBackHandler>();

/**
 * Intercept the Android hardware/gesture back button before the router
 * (used to leave native fullscreen first). Returning true consumes the back.
 */
export function onNativeBack(handler: NativeBackHandler): () => void {
  backHandlers.add(handler);
  return () => {
    backHandlers.delete(handler);
  };
}

/**
 * Fires when Android sends the app to the background. Used to pause video
 * when the user has turned background playback off.
 */
export function onNativeAppBackground(handler: () => void): () => void {
  if (!isNative()) return () => {};
  let active = true;
  const pending = App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) handler();
  });
  return () => {
    active = false;
    void pending
      .then((listener) => (active ? undefined : listener.remove()))
      .catch(() => undefined);
  };
}

export async function bootstrapNative(): Promise<void> {
  if (!isNative()) return;

  document.documentElement.classList.add('capacitor-native');

  try {
    const { baseUrl } = await Murakebe.start();
    apiBase = baseUrl.replace(/\/$/, '');
  } catch (error) {
    console.error('murakebe: the local API server could not start', error);
    return;
  }

  // Safe areas come from the SystemBars plugin config (insetsHandling: css)
  // and are consumed through --safe-area-inset-* in index.css.
  syncStatusBar(document.documentElement.dataset.themeMode === 'light' ? 'light' : 'dark');

  try {
    const edition = await Murakebe.edition();
    kidsEdition = edition.kids === true;
  } catch {
    kidsEdition = false;
  }

  // A PiP-close handoff removed the task but kept native audio alive. Reopen
  // the same watch page so the player can take playback back at its position.
  try {
    const session = parseNativePlaybackSession(await Murakebe.playbackSession());
    if (session) {
      restoredSession = session;
      const path = restoreWatchPath(window.location.pathname, session);
      if (path) window.history.replaceState(null, '', path);
    }
  } catch {
    restoredSession = null;
  }

  void App.addListener('backButton', ({ canGoBack }) => {
    for (const handler of Array.from(backHandlers).reverse()) {
      if (handler()) return;
    }
    if (canGoBack) {
      window.history.back();
    } else {
      void App.exitApp();
    }
  });
}
