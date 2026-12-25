import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { GirihPattern } from '@/components/GirihPattern';
import { MurakebeMark } from '@/components/MurakebeMark';
import { ParentPanel } from '@/components/ParentPanel';
import { SettingsHero } from '@/components/SettingsHero';
import { SiteHeader } from '@/components/SiteHeader';
import { UpdateRow } from '@/components/UpdateRow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { LOCALES } from '@/i18n/registry';
import { useLanguage } from '@/i18n/useLanguage';
import { api } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { refreshKids, useKids } from '@/lib/kids';
import { isNative, openLinkSettings } from '@/lib/native';
import { type DefaultQuality, QUALITY_OPTIONS, updateSettings, useSettings } from '@/lib/settings';
import {
  resetInstallId,
  setTelemetryEnabled,
  telemetryPayload,
  useTelemetry,
} from '@/lib/telemetry';
import { setTheme, type ThemeId, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

function Pill({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-medium transition-colors duration-200',
        active ? 'bg-gold/90 text-[#0b0f14]' : 'text-muted hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}

function Row({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-fg">{label}</p>
        {description ? (
          <p className="mt-1 max-w-md text-[12px] leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { language, languages, setLanguage } = useLanguage();
  const settings = useSettings();
  const telemetry = useTelemetry();
  const kids = useKids();
  const kidsMode = kids.active;
  const queryClient = useQueryClient();
  const desktop = !isNative();

  useDocumentTitle(`${t('settings.title')} — murakebe`);

  const toolsQuery = useQuery({
    queryKey: ['tools'],
    queryFn: () => api.tools(),
    enabled: desktop,
    staleTime: 60 * 1000,
    retry: false,
  });

  const updateTools = useMutation({
    mutationFn: () => api.updateYtDlp(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tools'] }),
  });

  const setQuality = (quality: DefaultQuality) => updateSettings({ defaultQuality: quality });

  const tools = toolsQuery.data;
  const updateStatus = updateTools.isPending
    ? t('settings.updating')
    : updateTools.error
      ? translateError(t, updateTools.error)
      : updateTools.data
        ? updateTools.data.updated
          ? t('settings.updateDone', { version: updateTools.data.after ?? '—' })
          : t('settings.updateCurrent')
        : null;

  return (
    <div className="relative flex min-h-svh flex-col">
      <GirihPattern />
      <SiteHeader back />

      <main className="relative mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-8 sm:px-6 sm:pt-12">
        <SettingsHero />

        <div className="mt-8">
          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">{t('settings.languageSection')}</p>
            <Row label={t('language.rowLabel')} description={t('language.description')}>
              <div className="flex rounded-full border border-line bg-surface/55 p-0.5">
                {languages.map((code) => (
                  <Pill key={code} active={code === language} onClick={() => setLanguage(code)}>
                    {LOCALES[code].endonym}
                  </Pill>
                ))}
              </div>
            </Row>
          </section>

          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">{t('settings.appearanceSection')}</p>
            <AppearanceRow />
          </section>

          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">{t('settings.playbackSection')}</p>
            <Row
              label={t('settings.backgroundPlayLabel')}
              description={t('settings.backgroundPlayDescription')}
            >
              <div className="flex rounded-full border border-line bg-surface/55 p-0.5">
                <Pill
                  active={settings.backgroundPlay}
                  onClick={() => updateSettings({ backgroundPlay: true })}
                >
                  {t('settings.telemetryOn')}
                </Pill>
                <Pill
                  active={!settings.backgroundPlay}
                  onClick={() => updateSettings({ backgroundPlay: false })}
                >
                  {t('settings.telemetryOff')}
                </Pill>
              </div>
            </Row>
            <Row
              label={t('settings.defaultQuality')}
              description={t('settings.defaultQualityDescription')}
            >
              <div className="flex flex-wrap gap-1 rounded-full border border-line bg-surface/55 p-0.5">
                {QUALITY_OPTIONS.map((option) => (
                  <Pill
                    key={option}
                    active={settings.defaultQuality === option}
                    onClick={() => setQuality(option)}
                  >
                    {option === 'auto' ? t('settings.qualityAuto') : `${option}p`}
                  </Pill>
                ))}
              </div>
            </Row>
          </section>

          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">
              {kidsMode ? t('kids.familySection') : t('parent.section')}
            </p>
            {kidsMode ? (
              <div className="max-w-md space-y-3">
                <p className="text-[13px] font-medium text-fg">
                  {kids.familyName ?? t('kids.title')}
                </p>
                <p className="text-[12px] text-muted">
                  {t('kids.rulesCount', { count: kids.ruleCount })} ·{' '}
                  {t('kids.channelsCount', { count: kids.channelCount })}
                </p>
                <p className="text-[12px] leading-relaxed text-muted">{t('kids.managedNote')}</p>
                <button
                  type="button"
                  onClick={() => void refreshKids()}
                  disabled={kids.syncing}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-3 py-1.5 text-[11.5px] font-medium text-gold-bright transition-colors hover:bg-gold/10 hover:text-fg disabled:opacity-60"
                >
                  <RefreshCw
                    size={12}
                    strokeWidth={2}
                    className={kids.syncing ? 'animate-spin' : undefined}
                    aria-hidden="true"
                  />
                  {kids.syncing ? t('kids.syncing') : t('kids.sync')}
                </button>
              </div>
            ) : (
              <>
                <p className="mb-4 max-w-md text-[12px] leading-relaxed text-muted">
                  {t('parent.intro')}
                </p>
                <ParentPanel />
              </>
            )}
          </section>

          {kidsMode ? null : (
            <section className="border-t border-line py-5">
              <p className="eyebrow mb-3">{t('settings.privacySection')}</p>
              <Row
                label={t('settings.telemetryLabel')}
                description={t('settings.telemetryDescription')}
              >
                <div className="flex rounded-full border border-line bg-surface/55 p-0.5">
                  <Pill active={telemetry.enabled} onClick={() => setTelemetryEnabled(true)}>
                    {t('settings.telemetryOn')}
                  </Pill>
                  <Pill active={!telemetry.enabled} onClick={() => setTelemetryEnabled(false)}>
                    {t('settings.telemetryOff')}
                  </Pill>
                </div>
              </Row>
              <details className="pt-1">
                <summary className="cursor-pointer list-none text-[12px] font-medium text-gold-bright transition-colors hover:text-fg">
                  {t('settings.telemetryPayload')}
                </summary>
                <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface/55 p-3 text-[11.5px] leading-relaxed text-fg/90">
                  {JSON.stringify(telemetryPayload(telemetry), null, 2)}
                </pre>
                <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-muted">
                  {t('settings.telemetryPayloadNote')}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11.5px] tabular-nums text-muted">
                    {t('settings.telemetryLastSent')}:{' '}
                    {telemetry.lastPing ?? t('settings.telemetryNever')}
                  </span>
                  <button
                    type="button"
                    onClick={() => resetInstallId()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11.5px] font-medium text-muted transition-colors hover:border-gold/35 hover:text-gold-bright"
                  >
                    {t('settings.telemetryReset')}
                  </button>
                </div>
                <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-muted/80">
                  {t('settings.telemetryResetNote')}
                </p>
              </details>
            </section>
          )}

          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">{t('settings.toolsSection')}</p>
            <Row label={t('settings.ytDlpVersion')} description={t('settings.toolsDescription')}>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="text-[12.5px] tabular-nums text-muted">
                  {tools?.ytDlp ?? (toolsQuery.isLoading ? '…' : t('settings.ytDlpMissing'))}
                </span>
                <button
                  type="button"
                  onClick={() => updateTools.mutate()}
                  disabled={updateTools.isPending}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-3 py-1.5 text-[11.5px] font-medium text-gold-bright transition-colors hover:bg-gold/10 hover:text-fg disabled:opacity-60"
                >
                  {updateTools.isPending ? (
                    <Loader2
                      size={12}
                      strokeWidth={2}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
                  )}
                  {updateTools.isPending ? t('settings.updating') : t('settings.update')}
                </button>
              </div>
            </Row>
            <Row label={t('settings.ffmpeg')}>
              <span className="text-[12.5px] text-muted">
                {tools?.ffmpeg ? t('settings.ffmpegReady') : t('settings.ffmpegMissing')}
              </span>
            </Row>
            {updateStatus ? (
              <p role="status" className="text-right text-[11px] leading-relaxed text-muted">
                {updateStatus}
              </p>
            ) : null}
          </section>

          {desktop ? null : (
            <section className="border-t border-line py-5">
              <p className="eyebrow mb-3">{t('settings.linksSection')}</p>
              <Row
                label={t('settings.linkHandlerLabel')}
                description={t('settings.linkHandlerDescription')}
              >
                <button
                  type="button"
                  onClick={() => void openLinkSettings()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-3 py-1.5 text-[11.5px] font-medium text-gold-bright transition-colors hover:bg-gold/10 hover:text-fg"
                >
                  {t('settings.linkHandlerButton')}
                </button>
              </Row>
              <p className="max-w-md text-[11.5px] leading-relaxed text-muted/80">
                {t('settings.linkHandlerNote')}
              </p>
            </section>
          )}

          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">{t('settings.updateSection')}</p>
            <UpdateRow />
          </section>

          <section className="border-t border-line py-5">
            <p className="eyebrow mb-3">{t('settings.aboutSection')}</p>
            <dl className="space-y-3 pt-1 text-[12.5px]">
              <div className="flex items-baseline justify-between gap-6">
                <dt className="text-muted">{t('settings.version')}</dt>
                <dd className="tabular-nums text-fg">{__APP_VERSION__}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-6">
                <dt className="text-muted">{t('settings.license')}</dt>
                <dd className="text-fg">GPL-3.0</dd>
              </div>
            </dl>
            <p className="mt-5 max-w-md text-[12px] leading-relaxed text-muted/85">
              {kidsMode ? t('kids.localOnly') : t('settings.localOnly')}
            </p>
          </section>

          <div className="border-t border-line pt-10">
            <MurakebeMark size={64} className="mx-auto opacity-70" />
          </div>
        </div>
      </main>
    </div>
  );
}

/** NISBET has exactly two themes; the row is a two-state switch. */
function AppearanceRow() {
  const { t } = useTranslation();
  const { id } = useTheme();
  const options: Array<{ id: ThemeId; label: string }> = [
    { id: 'murekkep', label: 'MÜREKKEP' },
    { id: 'ahari', label: 'AHARÎ' },
  ];
  return (
    <Row label={t('settings.appearanceSection')} description={t('settings.appearanceDescription')}>
      <fieldset className="flex border-0 p-0 m-0" aria-label={t('settings.appearanceSection')}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={id === option.id}
            onClick={() => setTheme(option.id)}
            className={
              id === option.id
                ? 'nisbet-btn nisbet-btn--primary nisbet-btn--sm'
                : 'nisbet-btn nisbet-btn--ghost nisbet-btn--sm'
            }
          >
            {option.label}
          </button>
        ))}
      </fieldset>
    </Row>
  );
}
