import { Loader2, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GirihPattern } from '@/components/GirihPattern';
import { LanguageMenu } from '@/components/LanguageMenu';
import { MurakebeMark } from '@/components/MurakebeMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { clearPairError, normalizePairingCode, pairDevice, refreshKids, useKids } from '@/lib/kids';

const PAIR_ERROR_KEYS = {
  invalid_code: 'kids.error_invalid_code',
  code_used: 'kids.error_code_used',
  code_expired: 'kids.error_code_expired',
  too_many_attempts: 'kids.error_too_many_attempts',
  not_configured: 'kids.error_not_configured',
  network_error: 'kids.error_network',
  server_error: 'kids.error_generic',
  invalid_device_id: 'kids.error_invalid_device_id',
} as const;

type PairErrorKey = (typeof PAIR_ERROR_KEYS)[keyof typeof PAIR_ERROR_KEYS] | 'kids.error_generic';

function pairErrorKey(code: string | null): PairErrorKey {
  if (!code) return 'kids.error_generic';
  return PAIR_ERROR_KEYS[code as keyof typeof PAIR_ERROR_KEYS] ?? 'kids.error_generic';
}

/**
 * Full-screen onboarding / fail-closed lock for Murakebe Kids. Shown before any
 * content route until the native layer has fetched verified family rules.
 */
export function KidsGate() {
  const { t } = useTranslation();
  const kids = useKids();
  const [code, setCode] = useState('');

  useDocumentTitle('Murakebe Kids');

  useEffect(() => {
    if (kids.pendingCode) setCode(formatCode(kids.pendingCode));
  }, [kids.pendingCode]);

  const submitPair = (event: FormEvent) => {
    event.preventDefault();
    void pairDevice(code);
  };

  const pairing = kids.phase === 'pairing';
  const locked = kids.phase === 'locked';
  const booting = kids.phase === 'boot';

  return (
    <div className="relative flex min-h-svh flex-col overflow-hidden">
      <GirihPattern />

      <header className="relative mx-auto flex w-full max-w-3xl items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+1.1rem)] sm:px-6">
        <span className="flex items-center gap-2.5">
          <MurakebeMark variant="compact" size={18} />
          <span className="font-serif text-[21px] font-medium leading-none tracking-[-0.025em] text-fg">
            murakebe <span className="text-gold">kids</span>
          </span>
        </span>
        <LanguageMenu />
      </header>

      <main className="relative mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 pb-16 pt-8 sm:px-6">
        <div className="kids-panel">
          <div className="kids-panel-inner">
            <div className="mb-6 flex h-12 w-12 items-center justify-center nisbet-chamfer-sm bg-gold/10 text-gold-bright">
              {pairing ? (
                <LockKeyhole size={22} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <ShieldCheck size={22} strokeWidth={1.6} aria-hidden="true" />
              )}
            </div>

            {booting ? (
              <div role="status" aria-live="polite">
                <p className="eyebrow">{t('kids.title')}</p>
                <h1 className="mt-2 font-serif text-[30px] leading-tight tracking-[-0.02em] text-fg">
                  {t('kids.pairTitle')}
                </h1>
                <p className="mt-4 flex items-center gap-2 text-[13px] text-muted">
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  {t('kids.loading')}
                </p>
              </div>
            ) : locked ? (
              <div>
                <p className="eyebrow">{t('kids.title')}</p>
                <h1 className="mt-2 font-serif text-[30px] leading-tight tracking-[-0.02em] text-fg">
                  {t('kids.lockedTitle')}
                </h1>
                <p className="mt-4 text-[13px] leading-relaxed text-muted">
                  {kids.reason === 'not_configured'
                    ? t('kids.notConfigured')
                    : t('kids.lockedBody')}
                </p>
                {kids.reason !== 'not_configured' ? (
                  <button
                    type="button"
                    onClick={() => void refreshKids()}
                    disabled={kids.syncing}
                    className="nisbet-btn nisbet-btn--secondary nisbet-btn--lg mt-6"
                  >
                    <span>
                      {kids.syncing ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                      )}
                      {t('kids.retry')}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : pairing ? (
              <div>
                <p className="eyebrow">{t('kids.title')}</p>
                <h1 className="mt-2 font-serif text-[30px] leading-tight tracking-[-0.02em] text-fg">
                  {t('kids.pairTitle')}
                </h1>
                <p className="mt-4 text-[13px] leading-relaxed text-muted">{t('kids.pairIntro')}</p>
                {kids.reason === 'unauthorized' ? (
                  <p
                    role="status"
                    className="mt-4 nisbet-chamfer-sm bg-danger/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-danger"
                  >
                    {t('kids.unauthorizedNote')}
                  </p>
                ) : (
                  <p className="mt-3 text-[12px] leading-relaxed text-muted/85">
                    {t('kids.unpairedNote')}
                  </p>
                )}

                <form onSubmit={submitPair} className="mt-6 space-y-3">
                  <label
                    htmlFor="kids-pair-code"
                    className="block text-[11.5px] font-medium text-muted"
                  >
                    {t('kids.codeLabel')}
                  </label>
                  <span className="kids-code-field">
                    <input
                      id="kids-pair-code"
                      value={code}
                      onChange={(event) => {
                        setCode(formatCode(event.target.value));
                        clearPairError();
                      }}
                      placeholder={t('kids.codePlaceholder')}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                    />
                  </span>
                  {kids.pairError ? (
                    <p role="alert" className="text-[11.5px] leading-relaxed text-danger">
                      {t(pairErrorKey(kids.pairError))}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    disabled={kids.pairingBusy || normalizePairingCode(code).length !== 8}
                    className="nisbet-btn nisbet-btn--primary nisbet-btn--lg w-full"
                  >
                    {kids.pairingBusy ? (
                      <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                    ) : null}
                    {kids.pairingBusy ? t('kids.pairing') : t('kids.pair')}
                  </button>
                </form>

                <p className="mt-4 text-[11.5px] leading-relaxed text-muted/85">
                  {t('kids.qrNote')}
                </p>
              </div>
            ) : null}

            <div className="mt-6 border-t border-line pt-4">
              <p className="text-[11px] leading-relaxed text-muted/85">{t('kids.privacyNote')}</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function formatCode(raw: string): string {
  const normalized = normalizePairingCode(raw);
  return normalized.length > 4 ? `${normalized.slice(0, 4)} ${normalized.slice(4)}` : normalized;
}
