import type { StreamQuality } from '@murakebe/shared';
import { BLOCK_RULES_HEADER, BLOCKED_CHANNELS_HEADER } from '@murakebe/shared';
import { Check, ChevronDown, Download, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/lib/api';
import { blockHeaderFor } from '@/lib/blocking';
import { translateError } from '@/lib/errors';
import {
  apiUrl,
  cancelNativeDownload,
  downloadExternalNative,
  downloadNative,
  isNative,
  type NativeDownloadResult,
  onNativeDownloadProgress,
} from '@/lib/native';
import { cn, formatBytes } from '@/lib/utils';

const FALLBACK_HEIGHTS = [1080, 720, 480, 360];
const AUDIO_BITRATES = [320, 256, 192, 128];

type Phase = 'idle' | 'preparing' | 'downloading' | 'saving' | 'done' | 'error';

type Choice = { kind: 'mp4'; height: number } | { kind: 'mp3'; bitrate: number };

interface DownloadButtonProps {
  id: string;
  qualities: StreamQuality[];
  /** When set, yt-dlp downloads the TikTok/Instagram post instead of YouTube. */
  externalUrl?: string;
  /** Selected audio track for MP3/MP4 downloads (dubbing vs original). */
  audio?: string | null;
}

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return utf8[1];
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1] ?? null;
}

function downloadUrl(
  id: string,
  choice: Choice,
  externalUrl?: string,
  audio?: string | null,
): string {
  const audioParam = !externalUrl && audio ? `&audio=${encodeURIComponent(audio)}` : '';
  const params =
    choice.kind === 'mp3'
      ? `format=mp3&bitrate=${choice.bitrate}${audioParam}`
      : `format=mp4&height=${choice.height}${audioParam}`;

  if (externalUrl) {
    return apiUrl(`/api/download/external?url=${encodeURIComponent(externalUrl)}&${params}`);
  }
  return apiUrl(`/api/download/${encodeURIComponent(id)}?${params}`);
}

export function DownloadButton({ id, qualities, externalUrl, audio }: DownloadButtonProps) {
  const { t } = useTranslation();
  const native = isNative();
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<'down' | 'up'>('down');
  const [phase, setPhase] = useState<Phase>('idle');
  const [choice, setChoice] = useState<Choice | null>(null);
  const [received, setReceived] = useState(0);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const mainButtonRef = useRef<HTMLButtonElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const runRef = useRef(0);

  const heights = useMemo(() => {
    if (externalUrl) return [0];
    const available = qualities
      .map((quality) => quality.height)
      .filter((value) => Number.isFinite(value) && value > 0);
    const unique = [...new Set(available)].sort((a, b) => b - a);
    return unique.length > 0 ? unique : FALLBACK_HEIGHTS;
  }, [qualities, externalUrl]);

  const best: Choice = { kind: 'mp4', height: heights[0] ?? 1080 };
  const selected = choice ?? best;
  const percent = total > 0 ? Math.round((received / total) * 100) : null;
  const active = phase === 'preparing' || phase === 'downloading';

  const label = (value: Choice) =>
    value.kind === 'mp3'
      ? t('download.audioLabel', { bitrate: value.bitrate })
      : externalUrl && value.height === 0
        ? 'MP4'
        : t('download.videoLabel', { height: value.height });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      mainButtonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!native) return;
    let handle: { remove: () => Promise<void> } | undefined;
    let mounted = true;

    void onNativeDownloadProgress((progress) => {
      if (progress.id !== id) return;
      if (progress.phase === 'preparing') {
        setPhase('preparing');
        setReceived(0);
        setTotal(0);
      } else if (progress.phase === 'downloading') {
        setPhase('downloading');
        setReceived(progress.received);
        setTotal(progress.total);
      } else {
        setPhase('saving');
      }
    }).then((listener) => {
      if (mounted) handle = listener;
      else void listener.remove();
    });

    return () => {
      mounted = false;
      void handle?.remove();
    };
  }, [id, native]);

  const choosePlacement = (needed: number): 'down' | 'up' => {
    const anchor = menuRef.current;
    if (!anchor) return 'down';
    const rect = anchor.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    return below < needed && rect.top > below ? 'up' : 'down';
  };

  const reset = () => {
    controllerRef.current = null;
    setPhase('idle');
    setReceived(0);
    setTotal(0);
    setMessage(null);
    setLocation(null);
  };

  const cancel = () => {
    runRef.current += 1;
    controllerRef.current?.abort();
    if (native) void cancelNativeDownload().catch(() => undefined);
    reset();
  };

  const start = async (next: Choice) => {
    setOpen(false);
    setPlacement(choosePlacement(190));
    const run = ++runRef.current;

    if (native) {
      setChoice(next);
      setPhase('preparing');
      setReceived(0);
      setTotal(0);
      setMessage(null);
      setLocation(null);

      try {
        let result: NativeDownloadResult;
        const headers = blockHeaderFor(undefined);
        const blockHeader = headers[BLOCK_RULES_HEADER];
        const blockedChannelsHeader = headers[BLOCKED_CHANNELS_HEADER];
        if (externalUrl) {
          result = await downloadExternalNative({
            id,
            url: externalUrl,
            kind: next.kind,
            ...(next.kind === 'mp3' ? { bitrate: next.bitrate } : {}),
            ...(blockHeader ? { blockHeader } : {}),
            ...(blockedChannelsHeader ? { blockedChannelsHeader } : {}),
          });
        } else {
          result = await downloadNative({
            id,
            kind: next.kind,
            ...(next.kind === 'mp4' ? { height: next.height } : { bitrate: next.bitrate }),
            ...(audio ? { audio } : {}),
            ...(blockHeader ? { blockHeader } : {}),
            ...(blockedChannelsHeader ? { blockedChannelsHeader } : {}),
          });
        }
        if (run !== runRef.current) return;
        setPhase('done');
        setMessage(result.filename);
        setLocation(result.location);
      } catch (error) {
        if (run !== runRef.current) return;
        setPhase('error');
        const code = (error as { code?: unknown } | null)?.code;
        setMessage(code === 'filtered' ? t('errors.filtered') : translateError(t, error));
      }
      return;
    }

    controllerRef.current?.abort();

    const controller = new AbortController();
    controllerRef.current = controller;
    setChoice(next);
    setPhase('preparing');
    setReceived(0);
    setTotal(0);
    setMessage(null);
    setLocation(null);

    let response: Response;
    try {
      response = await fetch(downloadUrl(id, next, externalUrl, audio), {
        signal: controller.signal,
        headers: blockHeaderFor(undefined),
      });
    } catch {
      if (controller.signal.aborted) return;
      setPhase('error');
      setMessage(translateError(t, new ApiError('network', 0, 'network')));
      return;
    }

    if (!response.ok) {
      let code = 'download_failed';
      let text = '';
      try {
        const body = (await response.json()) as { error?: unknown; message?: unknown };
        if (typeof body.error === 'string') code = body.error;
        if (typeof body.message === 'string') text = body.message;
      } catch {
        // Keep the generic download message.
      }
      setPhase('error');
      setMessage(translateError(t, new ApiError(text || 'download_failed', response.status, code)));
      return;
    }

    const length = Number(response.headers.get('content-length') ?? 0);
    const expected = Number.isFinite(length) && length > 0 ? length : 0;
    setTotal(expected);
    setPhase('downloading');

    const reader = response.body?.getReader();
    if (!reader) {
      setPhase('error');
      setMessage(t('download.failed'));
      return;
    }

    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          receivedBytes += value.byteLength;
          setReceived(receivedBytes);
        }
      }
    } catch {
      if (controller.signal.aborted) return;
      setPhase('error');
      setMessage(t('download.failed'));
      return;
    }

    const fallbackName =
      next.kind === 'mp3' ? `${id}-${next.bitrate}kbps.mp3` : `${id}-${next.height}p.mp4`;
    const filename =
      filenameFromDisposition(response.headers.get('content-disposition')) ?? fallbackName;
    const blob = new Blob(chunks as BlobPart[], {
      type: next.kind === 'mp3' ? 'audio/mpeg' : 'video/mp4',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);

    reset();
  };

  const onMainClick = () => {
    if (active) {
      cancel();
      return;
    }
    const next = !open;
    if (next) setPlacement(choosePlacement(430));
    setOpen(next);
  };

  const showStatus = phase !== 'idle' && !open;
  const qualityTag = selected.kind === 'mp3' ? 'MP3' : externalUrl ? 'MP4' : `${selected.height}p`;

  return (
    <div ref={menuRef} className="relative flex items-stretch">
      <div className="dl-group">
        <button
          ref={mainButtonRef}
          type="button"
          className="dl-btn"
          onClick={onMainClick}
          aria-label={
            active
              ? t('download.cancel')
              : phase === 'done'
                ? t('download.done')
                : t('download.download')
          }
          aria-haspopup={active ? undefined : 'menu'}
          aria-expanded={active ? undefined : open}
        >
          {phase === 'done' && !active ? (
            <Check size={14} strokeWidth={2} aria-hidden="true" className="accent-text" />
          ) : (
            <Download
              size={14}
              strokeWidth={1.8}
              aria-hidden="true"
              className={cn(active && 'animate-pulse')}
            />
          )}
          <span className="whitespace-nowrap">
            {phase === 'preparing'
              ? t('download.preparing', { quality: label(selected) })
              : phase === 'downloading'
                ? `${percent ?? 0}%`
                : phase === 'saving'
                  ? t('download.saving')
                  : phase === 'done'
                    ? t('download.doneShort')
                    : t('download.download')}
          </span>
          {!active && phase !== 'done' ? (
            <span className="gold-text hidden sm:inline" style={{ fontSize: 10.5 }}>
              {qualityTag}
            </span>
          ) : null}
          {active ? (
            <X size={12} strokeWidth={2.2} aria-hidden="true" style={{ opacity: 0.75 }} />
          ) : (
            <ChevronDown
              size={14}
              strokeWidth={1.9}
              aria-hidden="true"
              style={{ transform: open ? 'rotate(180deg)' : undefined }}
            />
          )}
        </button>
      </div>

      {open ? (
        <div
          role="menu"
          aria-label={t('download.chooseQuality')}
          className={cn(
            'app-menu absolute right-0 z-40 max-h-[min(70vh,460px)] w-56 max-w-[calc(100vw-32px)] overflow-y-auto py-1',
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <p className="nisbet-overline" style={{ display: 'block', padding: '6px 12px' }}>
            {t('download.videoGroup')}
          </p>
          {heights.map((height, index) => {
            const checked = selected.kind === 'mp4' && selected.height === height;
            return (
              <button
                key={`v-${height}`}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                onClick={() => void start({ kind: 'mp4', height })}
                className="dl-item"
              >
                <span>{height === 0 ? 'MP4' : `${height}p`}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {index === 0 ? (
                    <span className="nisbet-overline">{t('download.best')}</span>
                  ) : null}
                  {checked ? (
                    <Check size={14} strokeWidth={2.2} className="accent-text" aria-hidden="true" />
                  ) : null}
                </span>
              </button>
            );
          })}

          <div style={{ margin: '4px 0', height: 1, background: 'var(--nb-divider)' }} />
          <p className="nisbet-overline" style={{ display: 'block', padding: '6px 12px' }}>
            {t('download.audioGroup')}
          </p>
          {AUDIO_BITRATES.map((bitrate) => {
            const checked = selected.kind === 'mp3' && selected.bitrate === bitrate;
            return (
              <button
                key={`a-${bitrate}`}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                onClick={() => void start({ kind: 'mp3', bitrate })}
                className="dl-item"
              >
                <span>{t('download.bitrate', { bitrate })}</span>
                {checked ? (
                  <Check size={14} strokeWidth={2.2} className="accent-text" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {showStatus ? (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'app-menu absolute right-0 z-40 w-64 max-w-[calc(100vw-32px)] p-3',
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 11.5,
                fontWeight: 600,
                color: 'var(--nb-text-primary)',
              }}
            >
              {phase === 'error'
                ? t('download.failed')
                : phase === 'done'
                  ? t('download.done')
                  : label(selected)}
            </p>
            <button
              type="button"
              onClick={cancel}
              aria-label={t('download.cancel')}
              title={t('download.cancel')}
              className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost"
              style={{ width: 32, height: 32, minWidth: 32, padding: 0 }}
            >
              <X size={13} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {phase === 'error' ? (
            <>
              <p
                style={{
                  margin: '6px 0 0',
                  fontSize: 11,
                  lineHeight: 1.55,
                  color: 'var(--nb-text-secondary)',
                }}
              >
                {message ?? t('download.failed')}
              </p>
              <button
                type="button"
                onClick={() => void start(selected)}
                className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
                style={{ marginTop: 10, width: '100%' }}
              >
                <span>{t('download.again')}</span>
              </button>
            </>
          ) : phase === 'done' ? (
            <>
              <p
                style={{
                  margin: '6px 0 0',
                  overflowWrap: 'anywhere',
                  fontSize: 11,
                  lineHeight: 1.55,
                  color: 'var(--nb-text-secondary)',
                }}
              >
                {message}
              </p>
              {location ? (
                <p
                  style={{
                    margin: '4px 0 0',
                    overflowWrap: 'anywhere',
                    fontSize: 10.5,
                    lineHeight: 1.55,
                    color: 'var(--nb-text-secondary)',
                  }}
                >
                  {t('download.savedTo', { location })}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <div
                style={{
                  marginTop: 10,
                  height: 6,
                  overflow: 'hidden',
                  background: 'var(--nb-bg-recessed)',
                }}
              >
                {phase === 'preparing' || phase === 'saving' || percent == null ? (
                  <div className="animate-progress-indeterminate h-full w-1/3 bg-[var(--nb-turkuaz)]" />
                ) : (
                  <div
                    className="h-full bg-[var(--nb-turkuaz)] transition-[width] duration-200"
                    style={{ width: `${percent}%` }}
                  />
                )}
              </div>
              <p
                className="nisbet-nums"
                style={{
                  margin: '6px 0 0',
                  fontSize: 10.5,
                  lineHeight: 1.55,
                  color: 'var(--nb-text-secondary)',
                }}
              >
                {phase === 'preparing'
                  ? t('download.preparing', { quality: label(selected) })
                  : phase === 'saving'
                    ? t('download.converting')
                    : total > 0
                      ? `${t('download.received', {
                          received: formatBytes(received),
                          total: formatBytes(total),
                        })}${percent != null ? ` · ${percent}%` : ''}`
                      : t('download.saving')}
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
