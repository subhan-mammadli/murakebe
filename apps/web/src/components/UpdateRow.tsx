import { Download, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Chamfer } from '@/components/nisbet';
import {
  canInstallUpdate,
  installUpdate,
  isNative,
  onUpdateProgress,
  openInstallSettings,
  type UpdateProgress,
} from '@/lib/native';
import { checkForUpdate, useUpdateStatus } from '@/lib/update';

/**
 * Release check plus, on Android, the one-tap update flow. The system
 * installer still asks for confirmation; this only removes the manual
 * download and file-opening steps.
 */
export function UpdateRow() {
  const { t } = useTranslation();
  const status = useUpdateStatus();
  const native = isNative();
  const [canInstall, setCanInstall] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!native) return;
    void canInstallUpdate()
      .then(({ canInstall: value }) => setCanInstall(value))
      .catch(() => setCanInstall(null));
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

  const begin = async (url: string, version: string) => {
    setStarted(true);
    try {
      await installUpdate({ url, version });
    } catch {
      setStarted(false);
    }
  };

  const percent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.received / progress.total) * 100))
      : null;

  const checking = status.kind === 'checking';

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

      {status.kind === 'available' ? (
        <Chamfer
          c={8}
          double
          line="var(--nb-hairline)"
          surface="var(--nb-bg-recessed)"
          innerClassName="p-3"
        >
          {status.notes ? (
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
              {status.notes}
            </pre>
          ) : null}
          <div
            style={{
              marginTop: status.notes ? 10 : 0,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {native ? (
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
                  onClick={() => void begin(status.url, status.version)}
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
    </div>
  );
}
