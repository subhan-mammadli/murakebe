import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { Notice } from '@/components/Notice';
import { StarLoader } from '@/components/StarLoader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { contentTarget } from '@/lib/links';
import { isNative, openExternalUrl, openInAppBrowser } from '@/lib/native';

type Navigate = ReturnType<typeof useNavigate>;

/** Return to the page that linked here, or home when opened cold. */
function leaveBrowser(navigate: Navigate) {
  const state = window.history.state as { idx?: number } | null;
  if ((state?.idx ?? 0) > 0) {
    navigate(-1);
  } else {
    navigate('/', { replace: true });
  }
}

/**
 * `/browser?url=...` — the in-app browser launcher. On Android it opens the
 * WebView overlay with the current NISBET palette and labels, then returns to
 * the page that linked here once the overlay closes. On the web it explains
 * the native-only overlay and offers a normal new-tab link.
 */
export function BrowserPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const native = isNative();
  const url = (params.get('url') ?? '').trim();
  const valid = contentTarget(url) !== null;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const launched = useRef('');

  useDocumentTitle(`${t('browser.eyebrow')} — murakebe`);

  useEffect(() => {
    if (!native || !valid) return;
    const key = `${url}\u0000${attempt}`;
    if (launched.current === key) return;
    launched.current = key;
    setFailed(false);

    const styles = getComputedStyle(document.documentElement);
    const read = (name: string) => styles.getPropertyValue(name).trim() || undefined;
    void openInAppBrowser({
      url,
      background: read('--nb-bg-canvas'),
      surface: read('--nb-bg-elevated'),
      surfaceText: read('--nb-text-primary'),
      text: read('--nb-text-primary'),
      muted: read('--nb-text-secondary'),
      line: read('--nb-hairline'),
      dark: document.documentElement.dataset.themeMode !== 'light',
      back: t('browser.back'),
      close: t('browser.close'),
      retry: t('browser.retry'),
      errorTitle: t('browser.errorTitle'),
      errorBody: t('browser.errorBody'),
    })
      .then(() => leaveBrowser(navigate))
      .catch(() => setFailed(true));
  }, [native, valid, url, attempt, navigate, t]);

  if (!valid) {
    return (
      <div className="relative flex min-h-svh flex-col justify-center px-4">
        <Notice
          eyebrow={t('browser.eyebrow')}
          title={t('browser.invalidTitle')}
          message={t('browser.invalidMessage')}
          action={
            <button
              type="button"
              className="nisbet-btn nisbet-btn--primary"
              onClick={() => navigate('/', { replace: true })}
            >
              {t('common.backToNiche')}
            </button>
          }
        />
      </div>
    );
  }

  if (!native) {
    return (
      <div className="relative flex min-h-svh flex-col justify-center px-4">
        <Notice
          eyebrow={t('browser.eyebrow')}
          title={t('browser.webOnlyTitle')}
          message={t('browser.webOnlyMessage')}
          action={
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="nisbet-btn nisbet-btn--primary"
              style={{ textDecoration: 'none' }}
            >
              {t('browser.open')}
            </a>
          }
        />
      </div>
    );
  }

  if (failed) {
    return (
      <div className="relative flex min-h-svh flex-col justify-center px-4">
        <Notice
          eyebrow={t('browser.eyebrow')}
          title={t('browser.blockedTitle')}
          message={t('browser.blockedMessage')}
          action={
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              <button
                type="button"
                className="nisbet-btn nisbet-btn--primary"
                onClick={() => setAttempt((value) => value + 1)}
              >
                {t('browser.retry')}
              </button>
              <button
                type="button"
                className="nisbet-btn nisbet-btn--secondary"
                onClick={() => void openExternalUrl(url).catch(() => undefined)}
              >
                <span>{t('browser.openExternal')}</span>
              </button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-svh items-center justify-center">
      <StarLoader label={t('browser.opening')} />
    </div>
  );
}
