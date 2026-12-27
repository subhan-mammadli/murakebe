import type { LocalizedNotes, UpdateChannel } from '@murakebe/shared';
import { Check, Download, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Chamfer } from '@/components/nisbet';
import {
  canInstallUpdate,
  checkWebBundle,
  installUpdate,
  isNative,
  type NativeWebBundleStatus,
  onUpdateProgress,
  onUpdateReady,
  openInstallSettings,
  setNativeUpdateChannel,
  webBundleStatus,
} from '@/lib/native';
import {
  checkForUpdate,
  getUpdateChannel,
  RELEASES_PAGE,
  setUpdateChannel,
  useUpdateStatus,
} from '@/lib/update';
import {
  applyDownloadProgress,
  applyDownloadReady,
  downloadPercent,
  IDLE_DOWNLOAD,
  isDownloadBusy,
  markDownloadFailed,
  startDownload,
  type UpdateDownloadState,
} from '@/lib/update-progress';
import { formatBytes } from '@/lib/utils';

function pickNotes(notes: LocalizedNotes | null, language: string): string {
  if (!notes) return '';
  const turkish = language.toLowerCase().startsWith('tr');
  const primary = turkish ? notes.tr : notes.en;
  const fallback = turkish ? notes.en : notes.tr;
  return (primary.trim() || fallback.trim()).trim();
}

function ProgressMeter({
  value,
  label,
  valueText,
}: {
  value: number | null;
  label: string;
  valueText?: string;
}) {
  const indeterminate = value == null;
  return (
    <div
      className={`update-meter${indeterminate ? ' update-meter--indeterminate' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : value}
      aria-valuetext={valueText ?? (indeterminate ? label : `${value}%`)}
    >
      <span style={indeterminate ? undefined : { width: `${value}%` }} />
    </div>
  );
}

/**
 * Signed manifest check plus, on Android, the one-tap APK install and live web
 * bundle status. The system installer still asks for confirmation; the APK's
 * size and SHA-256 are verified before the installer opens.
 */
export function UpdateRow() {
  const { t, i18n } = useTranslation();
  const status = useUpdateStatus();
  const native = isNative();
  const [channel, setChannel] = useState<UpdateChannel>(() => getUpdateChannel());
  const [canInstall, setCanInstall] = useState<boolean | null>(null);
  const [download, setDownload] = useState<UpdateDownloadState>(IDLE_DOWNLOAD);
  const [bundle, setBundle] = useState<NativeWebBundleStatus | null>(null);
  const [bundleChecking, setBundleChecking] = useState(false);
  const [bundleMessage, setBundleMessage] = useState<'updated' | 'upToDate' | 'error' | null>(null);

  useEffect(() => {
    if (!native) return;
    void canInstallUpdate()
      .then(({ canInstall: value }) => setCanInstall(value))
      .catch(() => setCanInstall(null));
  }, [native]);

  useEffect(() => {
    if (!native) return;
    let mounted = true;
    void webBundleStatus()
      .then((value) => {
        if (mounted) setBundle(value);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [native]);

  useEffect(() => {
    if (!native) return;
    let mounted = true;
    let progressHandle: { remove: () => Promise<void> } | undefined;
    let readyHandle: { remove: () => Promise<void> } | undefined;
    void onUpdateProgress((event) => {
      setDownload((current) => applyDownloadProgress(current, event));
    })
      .then((listener) => {
        if (mounted) progressHandle = listener;
        else void listener.remove();
      })
      .catch(() => undefined);
    void onUpdateReady((event) => {
      setDownload((current) => applyDownloadReady(current, event.version));
    })
      .then((listener) => {
        if (mounted) readyHandle = listener;
        else void listener.remove();
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
      void progressHandle?.remove();
      void readyHandle?.remove();
    };
  }, [native]);

  useEffect(() => {
    if (status.kind !== 'available') setDownload(IDLE_DOWNLOAD);
  }, [status.kind]);

  const begin = async (url: string, version: string, sha256: string, size: number) => {
    setDownload(startDownload(version));
    try {
      await installUpdate({ url, version, sha256, size });
    } catch {
      setDownload((current) => markDownloadFailed(current, version, 'start'));
    }
  };

  const changeChannel = (next: UpdateChannel) => {
    if (next === channel) return;
    setUpdateChannel(next);
    setChannel(next);
    setDownload(IDLE_DOWNLOAD);
    setBundleMessage(null);
    if (native) {
      void setNativeUpdateChannel(next)
        .then((value) => setBundle(value))
        .catch(() => undefined);
    }
    void checkForUpdate(true);
  };

  const checkBundle = async () => {
    setBundleChecking(true);
    setBundleMessage(null);
    try {
      const next = await checkWebBundle();
      setBundle(next);
      if (next.updated) setBundleMessage('updated');
      else if (next.upToDate) setBundleMessage('upToDate');
      else if (next.lastError) setBundleMessage('error');
    } catch {
      setBundleMessage('error');
    } finally {
      setBundleChecking(false);
    }
  };

  const checking = status.kind === 'checking';
  const notes = status.kind === 'available' ? pickNotes(status.notes, i18n.language) : '';
  const availableVersion = status.kind === 'available' ? status.version : null;
  const downloadState =
    availableVersion !== null && download.version === availableVersion ? download : IDLE_DOWNLOAD;
  const busy = isDownloadBusy(downloadState);
  const percent = downloadPercent(downloadState);

  const progressValue =
    downloadState.phase === 'verifying'
      ? 100
      : downloadState.phase === 'downloading'
        ? percent
        : null;
  const progressDetail =
    downloadState.phase === 'starting'
      ? t('update.startingDetail')
      : downloadState.phase === 'verifying'
        ? t('update.verifyingDetail')
        : downloadState.total > 0
          ? t('update.downloaded', {
              received: formatBytes(downloadState.received),
              total: formatBytes(downloadState.total),
            })
          : t('update.downloading');
  const installLabel =
    downloadState.phase === 'starting'
      ? t('update.starting')
      : downloadState.phase === 'downloading'
        ? t('update.downloading')
        : downloadState.phase === 'verifying'
          ? t('update.verifying')
          : downloadState.phase === 'ready'
            ? t('update.reopenInstaller')
            : downloadState.phase === 'error'
              ? t('update.retry')
              : t('update.install');
  const downloadError =
    downloadState.phase === 'error'
      ? downloadState.error === 'start'
        ? t('update.startFailed')
        : t('update.downloadFailed')
      : null;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, maxWidth: '36rem' }}>
          <p
            role={status.kind === 'error' ? 'alert' : 'status'}
            className={status.kind === 'error' ? 'warm-text' : undefined}
            style={{
              margin: 0,
              fontSize: 13.5,
              fontWeight: 500,
              lineHeight: 1.45,
              color: status.kind === 'error' ? undefined : 'var(--nb-text-primary)',
            }}
          >
            {status.kind === 'available'
              ? t('update.available', { version: status.version })
              : status.kind === 'current'
                ? t('update.current')
                : status.kind === 'error'
                  ? t('update.error')
                  : status.kind === 'checking'
                    ? t('update.checkingTitle')
                    : t('update.title')}
          </p>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: 11.5,
              lineHeight: 1.65,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {native ? t('update.nativeNote') : t('update.desktopNote')}
          </p>
          {checking ? (
            <div className="update-check-progress">
              <ProgressMeter value={null} label={t('update.checkingTitle')} />
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void checkForUpdate(true)}
          disabled={checking || busy}
          aria-busy={checking || undefined}
          className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
        >
          <span>
            {checking ? (
              <Loader2 size={13} strokeWidth={2} aria-hidden="true" className="page-spin" />
            ) : (
              <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
            )}
            {checking ? t('update.checking') : t('update.check')}
          </span>
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 11.5,
            color: 'var(--nb-text-secondary)',
          }}
        >
          {t('update.channel')}
        </span>
        {(['stable', 'beta'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={channel === value}
            disabled={checking || busy}
            onClick={() => changeChannel(value)}
            className={`nisbet-btn nisbet-btn--sm ${
              channel === value ? 'nisbet-btn--primary' : 'nisbet-btn--secondary'
            }`}
          >
            {value === 'stable' ? t('update.channelStable') : t('update.channelBeta')}
          </button>
        ))}
        {channel === 'beta' ? (
          <span style={{ fontSize: 11.5, color: 'var(--nb-text-secondary)' }}>
            {t('update.betaNote')}
          </span>
        ) : null}
      </div>

      {status.kind === 'error' ? (
        <div>
          <a
            href={RELEASES_PAGE}
            className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
            style={{ textDecoration: 'none' }}
            target="_blank"
            rel="noreferrer"
          >
            {t('update.releasesPage')}
          </a>
        </div>
      ) : null}

      {status.kind === 'available' ? (
        <Chamfer
          c={8}
          double
          line="var(--nb-hairline)"
          surface="var(--nb-bg-recessed)"
          innerClassName="p-3"
        >
          {status.required ? (
            <p
              role="status"
              className="warm-text"
              style={{ margin: '0 0 8px', fontSize: 11.5, lineHeight: 1.55 }}
            >
              {t('update.required')}
            </p>
          ) : null}
          {notes ? (
            <pre
              style={{
                margin: 0,
                maxHeight: 160,
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                fontFamily: 'var(--nb-font-sans)',
                fontSize: 11.5,
                lineHeight: 1.65,
                color: 'var(--nb-text-secondary)',
              }}
            >
              {notes}
            </pre>
          ) : null}
          <div
            style={{
              marginTop: notes ? 10 : 0,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {native && status.sha256 && status.size != null ? (
              canInstall === false ? (
                <button
                  type="button"
                  onClick={() => void openInstallSettings()}
                  className="nisbet-btn nisbet-btn--primary nisbet-btn--sm"
                >
                  {t('update.allowInstall')}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busy || undefined}
                  onClick={() =>
                    void begin(status.url, status.version, status.sha256 ?? '', status.size ?? 0)
                  }
                  className="nisbet-btn nisbet-btn--primary nisbet-btn--sm"
                >
                  {busy ? (
                    <Loader2 size={13} strokeWidth={2} aria-hidden="true" className="page-spin" />
                  ) : downloadState.phase === 'ready' ? (
                    <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                  ) : downloadState.phase === 'error' ? (
                    <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Download size={13} strokeWidth={2} aria-hidden="true" />
                  )}
                  {installLabel}
                </button>
              )
            ) : (
              <a
                href={status.url}
                className="nisbet-btn nisbet-btn--primary nisbet-btn--sm"
                style={{ textDecoration: 'none' }}
                target="_blank"
                rel="noreferrer"
              >
                <Download size={13} strokeWidth={2} aria-hidden="true" />
                {t('update.download')}
              </a>
            )}
          </div>
          {busy ? (
            <div className="update-download-progress">
              <ProgressMeter
                value={progressValue}
                label={t('update.progressLabel')}
                valueText={progressDetail + (percent != null ? ` · ${percent}%` : '')}
              />
              <div className="update-progress-meta">
                <span>{progressDetail}</span>
                {percent != null ? (
                  <span className="nisbet-mono nisbet-nums">{percent}%</span>
                ) : null}
              </div>
            </div>
          ) : downloadError ? (
            <p
              role="alert"
              className="warm-text"
              style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.6 }}
            >
              {downloadError}
            </p>
          ) : downloadState.phase === 'ready' ? (
            <p
              role="status"
              className="gold-text"
              style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.6 }}
            >
              {t('update.ready')}
            </p>
          ) : null}
        </Chamfer>
      ) : null}

      {native ? (
        <Chamfer
          c={8}
          double
          line="var(--nb-hairline)"
          surface="var(--nb-bg-recessed)"
          innerClassName="p-3"
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p
                style={{
                  margin: 0,
                  fontSize: 12,
                  fontWeight: 500,
                  color: 'var(--nb-text-primary)',
                }}
              >
                {t('update.webBundle')}
              </p>
              <p
                aria-live="polite"
                style={{
                  margin: '3px 0 0',
                  fontSize: 11.5,
                  lineHeight: 1.55,
                  color:
                    bundleMessage === 'error' ? 'var(--nb-text-warm)' : 'var(--nb-text-secondary)',
                }}
              >
                {bundle
                  ? bundleMessage === 'updated'
                    ? t('update.webBundleUpdated', { version: bundle.activeVersion })
                    : bundleMessage === 'upToDate'
                      ? t('update.webBundleUpToDate')
                      : bundleMessage === 'error'
                        ? t('update.webBundleFailed')
                        : bundleChecking
                          ? t('update.webBundleChecking')
                          : bundle.activeVersion > bundle.embeddedVersion
                            ? t('update.webBundleActive', {
                                active: bundle.activeVersion,
                                embedded: bundle.embeddedVersion,
                              })
                            : t('update.webBundleBundled', { version: bundle.embeddedVersion })
                  : t('update.webBundleChecking')}
              </p>
            </div>
            <button
              type="button"
              disabled={bundleChecking}
              aria-busy={bundleChecking || undefined}
              onClick={() => void checkBundle()}
              className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
            >
              <span>
                {bundleChecking ? (
                  <Loader2 size={13} strokeWidth={2} aria-hidden="true" className="page-spin" />
                ) : (
                  <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                )}
                {bundleChecking ? t('update.checking') : t('update.webBundleCheck')}
              </span>
            </button>
          </div>
          {bundleChecking ? (
            <div className="update-bundle-progress">
              <ProgressMeter value={null} label={t('update.webBundleChecking')} />
            </div>
          ) : null}
        </Chamfer>
      ) : null}
    </div>
  );
}
