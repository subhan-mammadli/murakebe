import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export type ThemeMode = 'dark' | 'light';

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
    listener: (event: { command: string }) => void,
  ): Promise<PluginListenerHandle>;
  setPlaybackState(options: {
    playing: boolean;
    title?: string;
    kind?: 'video' | 'audio';
  }): Promise<void>;
}

const Murakebe = registerPlugin<MurakebeBridge>('Murakebe');

interface UpdaterBridge {
  canInstall(): Promise<{ canInstall: boolean }>;
  openInstallSettings(): Promise<void>;
  installUpdate(options: { url: string; version: string }): Promise<{ started: boolean }>;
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

/** Native picture-in-picture on Android (home button keeps the video). */
export function setNativePlaybackState(options: {
  playing: boolean;
  title?: string;
  kind?: 'video' | 'audio';
}): Promise<void> {
  return Murakebe.setPlaybackState(options);
}

export function onNativePipChange(
  listener: (event: { inPip: boolean }) => void,
): Promise<PluginListenerHandle> {
  return Murakebe.addListener('pipChanged', listener);
}

/** Pause/play actions from the Android playback notification. */
export function onNativeMediaCommand(
  listener: (event: { command: string }) => void,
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
}): Promise<{ started: boolean }> {
  return Updater.installUpdate(options);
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
  void StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {
    /* the status bar is cosmetic; ignore failures */
  });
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

  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined);
  syncStatusBar(document.documentElement.dataset.themeMode === 'light' ? 'light' : 'dark');

  try {
    const edition = await Murakebe.edition();
    kidsEdition = edition.kids === true;
  } catch {
    kidsEdition = false;
  }

  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void App.exitApp();
    }
  });
}
