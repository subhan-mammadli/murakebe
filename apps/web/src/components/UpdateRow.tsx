import { Download, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-fg">
            {status.kind === 'available'
              ? t('update.available', { version: status.version })
              : status.kind === 'current'
                ? t('update.current')
                : status.kind === 'error'
                  ? t('update.error')
                  : t('update.title')}
          </p>
          <p className="mt-1 max-w-md text-[11.5px] leading-relaxed text-muted">
            {native ? t('update.nativeNote') : t('update.desktopNote')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkForUpdate(true)}
          disabled={status.kind === 'checking'}
          className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-3 py-1.5 text-[11.5px] font-medium text-gold-bright transition-colors hover:bg-gold/10 hover:text-fg disabled:opacity-60"
        >
          {status.kind === 'checking' ? (
            <Loader2 size={12} className="animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
          )}
          {status.kind === 'checking' ? t('update.checking') : t('update.check')}
        </button>
      </div>

      {status.kind === 'available' ? (
        <div className="rounded-lg border border-gold/25 bg-gold/[0.05] p-3">
          {status.notes ? (
            <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-muted">
              {status.notes}
            </pre>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {native ? (
              canInstall === false ? (
                <button
                  type="button"
                  onClick={() => void openInstallSettings()}
                  className="btn-gold"
                >
                  {t('update.allowInstall')}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={started}
                  onClick={() => void begin(status.url, status.version)}
                  className="btn-gold disabled:opacity-60"
                >
                  <Download size={13} strokeWidth={2} aria-hidden="true" />
                  {started ? t('update.downloading') : t('update.install')}
                </button>
              )
            ) : (
              <a href={status.url} className="btn-gold" target="_blank" rel="noreferrer">
                <Download size={13} strokeWidth={2} aria-hidden="true" />
                {t('update.download')}
              </a>
            )}
            {progress && progress.received >= 0 ? (
              <span className="text-[11px] tabular-nums text-faint">
                {percent != null ? `${percent}%` : t('update.downloading')}
              </span>
            ) : null}
          </div>
          {progress && progress.received < 0 ? (
            <p className="mt-2 text-[11px] text-danger">{t('update.downloadFailed')}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
