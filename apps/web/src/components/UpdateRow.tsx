import type { LocalizedNotes, UpdateChannel } from '@murakebe/shared';
import { Download, Loader2, RefreshCw } from 'lucide-react';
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
  openInstallSettings,
  setNativeUpdateChannel,
  type UpdateProgress,
  webBundleStatus,
} from '@/lib/native';
import {
  checkForUpdate,
  getUpdateChannel,
  RELEASES_PAGE,
  setUpdateChannel,
  useUpdateStatus,
} from '@/lib/update';

function pickNotes(notes: LocalizedNotes | null, language: string): string {
  if (!notes) return '';
  const turkish = language.toLowerCase().startsWith('tr');
  const primary = turkish ? notes.tr : notes.en;
  const fallback = turkish ? notes.en : notes.tr;
  return (primary.trim() || fallback.trim()).trim();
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
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [started, setStarted] = useState(false);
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
    let handle: { remove: () => Promise<void> } | undefined;
    void onUpdateProgress((event) => setProgress(event)).then((listener) => {
      if (mounted) handle = listener;
      else void listener.remove();
    });
    return () => {
      mounted = false;
      void handle?.remove();
    };
  }, [native]);

  const begin = async (url: string, version: string, sha256: string, size: number) => {
    setStarted(true);
    setProgress(null);
    try {
      await installUpdate({ url, version, sha256, size });
    } catch {
      setStarted(false);
    }
  };

  const changeChannel = (next: UpdateChannel) => {
    if (next === channel) return;
    setUpdateChannel(next);
    setChannel(next);
    setProgress(null);
    setStarted(false);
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

  const percent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.received / progress.total) * 100))
      : null;

  const checking = status.kind === 'checking';
  const notes = status.kind === 'available' ? pickNotes(status.notes, i18n.language) : '';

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
        </div>
        <button
          type="button"
          onClick={() => void checkForUpdate(true)}
          disabled={checking}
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
                  disabled={started}
                  onClick={() =>
                    void begin(status.url, status.version, status.sha256 ?? '', status.size ?? 0)
                  }
                  className="nisbet-btn nisbet-btn--primary nisbet-btn--sm"
                >
                  <Download size={13} strokeWidth={2} aria-hidden="true" />
                  {started ? t('update.downloading') : t('update.install')}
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
            {progress && progress.received >= 0 ? (
              <span
                className="nisbet-mono nisbet-nums"
                style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
              >
                {percent != null ? `${percent}%` : t('update.downloading')}
              </span>
            ) : null}
          </div>
          {progress && progress.received < 0 ? (
            <p role="alert" className="warm-text" style={{ margin: '8px 0 0', fontSize: 11.5 }}>
              {t('update.downloadFailed')}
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
        </Chamfer>
      ) : null}
    </div>
  );
}
