import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  Download,
  Info,
  Languages,
  Link2,
  Loader2,
  Lock,
  Palette,
  Play,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageShell, Panel, SectionTitle } from '@/components/PageShell';
import { ParentPanel } from '@/components/ParentPanel';
import { SettingsHero } from '@/components/SettingsHero';
import { UpdateRow } from '@/components/UpdateRow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { LOCALES } from '@/i18n/registry';
import { useLanguage } from '@/i18n/useLanguage';
import { api } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { formatStoredDay, localeFor } from '@/lib/format';
import { useKids } from '@/lib/kids';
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

const SOURCE_URL = 'https://github.com/subhan-mammadli/murakebe';

function Section({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <Panel innerClassName="p-5">
        <SectionTitle id={id} icon={icon}>
          {title}
        </SectionTitle>
        <div className="settings-rows">{children}</div>
      </Panel>
    </section>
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
    <div className="settings-row">
      <div style={{ minWidth: 0 }}>
        <p className="settings-row-label">{label}</p>
        {description ? <p className="settings-row-description">{description}</p> : null}
      </div>
      <div className="settings-row-control">{children}</div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn('nisbet-chip', active && 'nisbet-chip--active')}
      style={{ paddingInline: 14 }}
    >
      {children}
    </button>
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
    <Row label={t('settings.appearanceRow')} description={t('settings.appearanceDescription')}>
      <fieldset aria-label={t('settings.appearanceRow')} className="settings-chips">
        {options.map((option) => (
          <Chip key={option.id} active={id === option.id} onClick={() => setTheme(option.id)}>
            {option.label}
          </Chip>
        ))}
      </fieldset>
    </Row>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { language, languages, setLanguage } = useLanguage();
  const locale = localeFor(language);
  const settings = useSettings();
  const telemetry = useTelemetry();
  const kids = useKids();
  const kidsMode = kids.active;
  const queryClient = useQueryClient();
  const desktop = !isNative();
  const [resetArmed, setResetArmed] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useDocumentTitle(`${t('settings.title')} — murakebe`);

  const toolsQuery = useQuery({
    queryKey: ['tools'],
    queryFn: () => api.tools(),
    staleTime: 60 * 1000,
    retry: false,
  });

  const updateTools = useMutation({
    mutationFn: () => api.updateYtDlp(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tools'] }),
  });

  const setQuality = (quality: DefaultQuality) => updateSettings({ defaultQuality: quality });

  const tools = toolsQuery.data;
  const toolsStatus = updateTools.isPending
    ? t('settings.updating')
    : updateTools.error
      ? translateError(t, updateTools.error)
      : updateTools.data
        ? updateTools.data.updated
          ? t('settings.updateDone', { version: updateTools.data.after ?? '—' })
          : t('settings.updateCurrent')
        : null;

  return (
    <PageShell
      eyebrow={t('settings.eyebrow')}
      title={t('settings.title')}
      intro={t('settings.intro')}
      width={860}
    >
      <Section
        id="settings-language"
        title={t('settings.languageSection')}
        icon={<Languages size={16} strokeWidth={1.7} />}
      >
        <Row label={t('language.rowLabel')} description={t('language.description')}>
          <fieldset aria-label={t('language.rowLabel')} className="settings-chips">
            {languages.map((code) => (
              <Chip key={code} active={code === language} onClick={() => setLanguage(code)}>
                {LOCALES[code].endonym}
              </Chip>
            ))}
          </fieldset>
        </Row>
      </Section>

      <Section
        id="settings-appearance"
        title={t('settings.appearanceSection')}
        icon={<Palette size={16} strokeWidth={1.7} />}
      >
        <AppearanceRow />
      </Section>

      <Section
        id="settings-playback"
        title={t('settings.playbackSection')}
        icon={<Play size={16} strokeWidth={1.7} />}
      >
        <Row
          label={t('settings.backgroundPlayLabel')}
          description={t('settings.backgroundPlayDescription')}
        >
          <fieldset aria-label={t('settings.backgroundPlayLabel')} className="settings-chips">
            <Chip
              active={settings.backgroundPlay}
              onClick={() => updateSettings({ backgroundPlay: true })}
            >
              {t('settings.stateOn')}
            </Chip>
            <Chip
              active={!settings.backgroundPlay}
              onClick={() => updateSettings({ backgroundPlay: false })}
            >
              {t('settings.stateOff')}
            </Chip>
          </fieldset>
        </Row>
        <Row label={t('settings.musicModeLabel')} description={t('settings.musicModeDescription')}>
          <fieldset aria-label={t('settings.musicModeLabel')} className="settings-chips">
            <Chip active={settings.musicMode} onClick={() => updateSettings({ musicMode: true })}>
              {t('settings.stateOn')}
            </Chip>
            <Chip active={!settings.musicMode} onClick={() => updateSettings({ musicMode: false })}>
              {t('settings.stateOff')}
            </Chip>
          </fieldset>
        </Row>
        <Row
          label={t('settings.defaultQuality')}
          description={t('settings.defaultQualityDescription')}
        >
          <fieldset aria-label={t('settings.defaultQuality')} className="settings-chips">
            {QUALITY_OPTIONS.map((option) => (
              <Chip
                key={option}
                active={settings.defaultQuality === option}
                onClick={() => setQuality(option)}
              >
                {option === 'auto' ? t('settings.qualityAuto') : `${option}p`}
              </Chip>
            ))}
          </fieldset>
        </Row>
      </Section>

      {kidsMode ? (
        <SettingsHero />
      ) : (
        <Section
          id="settings-parent"
          title={t('parent.section')}
          icon={<Lock size={16} strokeWidth={1.7} />}
        >
          <p className="settings-lead">{t('parent.intro')}</p>
          <ParentPanel />
        </Section>
      )}

      {kidsMode ? null : (
        <Section
          id="settings-privacy"
          title={t('settings.privacySection')}
          icon={<ShieldCheck size={16} strokeWidth={1.7} />}
        >
          <Row
            label={t('settings.telemetryLabel')}
            description={t('settings.telemetryDescription')}
          >
            <fieldset aria-label={t('settings.telemetryLabel')} className="settings-chips">
              <Chip active={telemetry.enabled} onClick={() => setTelemetryEnabled(true)}>
                {t('settings.telemetryOn')}
              </Chip>
              <Chip active={!telemetry.enabled} onClick={() => setTelemetryEnabled(false)}>
                {t('settings.telemetryOff')}
              </Chip>
            </fieldset>
          </Row>

          <details className="settings-details">
            <summary>
              <span>{t('settings.telemetryPayload')}</span>
              <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
            </summary>
            <pre className="settings-pre">
              {JSON.stringify(telemetryPayload(telemetry), null, 2)}
            </pre>
            <p className="settings-note">{t('settings.telemetryPayloadNote')}</p>
            <div
              style={{
                marginTop: 10,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '8px 12px',
              }}
            >
              <span
                className="nisbet-mono nisbet-nums"
                style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
              >
                {t('settings.telemetryLastSent')}:{' '}
                {telemetry.lastPing
                  ? formatStoredDay(telemetry.lastPing, locale)
                  : t('settings.telemetryNever')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setResetArmed(true);
                  setResetDone(false);
                }}
                className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
              >
                <span>{t('settings.telemetryReset')}</span>
              </button>
            </div>
            {resetArmed ? (
              <fieldset
                aria-label={t('settings.telemetryResetConfirm')}
                style={{
                  margin: '10px 0 0',
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr)',
                  gap: 8,
                  border: 0,
                  padding: 0,
                }}
              >
                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    lineHeight: 1.5,
                    color: 'var(--nb-text-primary)',
                  }}
                >
                  {t('settings.telemetryResetConfirm')}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => {
                      resetInstallId();
                      setResetArmed(false);
                      setResetDone(true);
                    }}
                    className="nisbet-btn nisbet-btn--warm nisbet-btn--sm"
                  >
                    {t('settings.telemetryResetConfirmAction')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetArmed(false)}
                    className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </fieldset>
            ) : null}
            {resetDone ? (
              <p
                role="status"
                className="gold-text"
                style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.6 }}
              >
                {t('settings.telemetryResetDone')}
              </p>
            ) : null}
            <p className="settings-note">{t('settings.telemetryResetNote')}</p>
          </details>
        </Section>
      )}

      <Section
        id="settings-tools"
        title={t('settings.toolsSection')}
        icon={<Wrench size={16} strokeWidth={1.7} />}
      >
        <Row label={t('settings.ytDlpVersion')} description={t('settings.toolsDescription')}>
          <span
            className="nisbet-mono nisbet-nums"
            style={{ fontSize: 12, color: 'var(--nb-text-secondary)' }}
          >
            {tools?.ytDlp ??
              (toolsQuery.isLoading ? '…' : toolsQuery.isError ? '—' : t('settings.ytDlpMissing'))}
          </span>
          <button
            type="button"
            onClick={() => updateTools.mutate()}
            disabled={updateTools.isPending}
            className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
          >
            <span>
              {updateTools.isPending ? (
                <Loader2 size={13} strokeWidth={2} aria-hidden="true" className="page-spin" />
              ) : (
                <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
              )}
              {updateTools.isPending ? t('settings.updating') : t('settings.update')}
            </span>
          </button>
        </Row>
        <Row label={t('settings.ffmpeg')}>
          <span style={{ fontSize: 12.5, color: 'var(--nb-text-secondary)' }}>
            {toolsQuery.isError
              ? '—'
              : tools?.ffmpeg
                ? t('settings.ffmpegReady')
                : t('settings.ffmpegMissing')}
          </span>
        </Row>
        {toolsQuery.isError ? (
          <p
            role="alert"
            className="warm-text"
            style={{ margin: '10px 0 0', fontSize: 11.5, lineHeight: 1.6 }}
          >
            {translateError(t, toolsQuery.error)}
          </p>
        ) : null}
        {toolsStatus ? (
          <p
            role="status"
            style={{
              margin: '10px 0 0',
              fontSize: 11.5,
              lineHeight: 1.6,
              color: updateTools.error ? undefined : 'var(--nb-text-secondary)',
            }}
            className={updateTools.error ? 'warm-text' : undefined}
          >
            {toolsStatus}
          </p>
        ) : null}
      </Section>

      {desktop ? null : (
        <Section
          id="settings-links"
          title={t('settings.linksSection')}
          icon={<Link2 size={16} strokeWidth={1.7} />}
        >
          <Row
            label={t('settings.linkHandlerLabel')}
            description={t('settings.linkHandlerDescription')}
          >
            <button
              type="button"
              onClick={() => void openLinkSettings()}
              className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
            >
              <span>{t('settings.linkHandlerButton')}</span>
            </button>
          </Row>
          <p className="settings-note">{t('settings.linkHandlerNote')}</p>
        </Section>
      )}

      <Section
        id="settings-updates"
        title={t('settings.updateSection')}
        icon={<Download size={16} strokeWidth={1.7} />}
      >
        <div style={{ paddingTop: 12 }}>
          <UpdateRow />
        </div>
      </Section>

      <Section
        id="settings-about"
        title={t('settings.aboutSection')}
        icon={<Info size={16} strokeWidth={1.7} />}
      >
        <dl style={{ margin: 0 }}>
          <div className="settings-row" style={{ paddingBlock: 10 }}>
            <dt
              className="settings-row-label"
              style={{ fontWeight: 400, color: 'var(--nb-text-secondary)' }}
            >
              {t('settings.version')}
            </dt>
            <dd
              className="nisbet-mono nisbet-nums"
              style={{
                margin: 0,
                fontSize: 12,
                color: 'var(--nb-text-primary)',
              }}
            >
              {__APP_VERSION__}
            </dd>
          </div>
          <div className="settings-row" style={{ paddingBlock: 10 }}>
            <dt
              className="settings-row-label"
              style={{ fontWeight: 400, color: 'var(--nb-text-secondary)' }}
            >
              {t('settings.license')}
            </dt>
            <dd
              className="nisbet-mono"
              style={{ margin: 0, fontSize: 12, color: 'var(--nb-text-primary)' }}
            >
              GPL-3.0
            </dd>
          </div>
          <div className="settings-row" style={{ paddingBlock: 10 }}>
            <dt
              className="settings-row-label"
              style={{ fontWeight: 400, color: 'var(--nb-text-secondary)' }}
            >
              {t('settings.source')}
            </dt>
            <dd style={{ margin: 0, fontSize: 12 }}>
              <a
                href={SOURCE_URL}
                target="_blank"
                rel="noreferrer"
                className="page-link settings-source-link"
                style={{ overflowWrap: 'anywhere' }}
              >
                github.com/subhan-mammadli/murakebe
              </a>
            </dd>
          </div>
        </dl>
        <p className="settings-note">{kidsMode ? t('kids.localOnly') : t('settings.localOnly')}</p>
      </Section>
    </PageShell>
  );
}
