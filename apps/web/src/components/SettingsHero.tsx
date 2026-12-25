import { RefreshCw, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Panel, SectionTitle } from '@/components/PageShell';
import { refreshKids, useKids } from '@/lib/kids';

/**
 * Kids-only family summary in Settings. In the regular app this renders
 * nothing; the parent filter lives in its own section.
 */
export function SettingsHero() {
  const { t } = useTranslation();
  const kids = useKids();
  if (!kids.active) return null;

  return (
    <Panel innerClassName="p-5">
      <SectionTitle
        icon={<Users size={16} strokeWidth={1.7} />}
        meta={
          <button
            type="button"
            onClick={() => void refreshKids()}
            disabled={kids.syncing}
            className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
          >
            <span>
              <RefreshCw
                size={12}
                strokeWidth={2}
                aria-hidden="true"
                className={kids.syncing ? 'page-spin' : undefined}
              />
              {kids.syncing ? t('kids.syncing') : t('kids.sync')}
            </span>
          </button>
        }
      >
        {t('kids.familySection')}
      </SectionTitle>

      <p
        style={{
          margin: '12px 0 0',
          fontSize: 13.5,
          fontWeight: 500,
          lineHeight: 1.45,
          color: 'var(--nb-text-primary)',
          overflowWrap: 'anywhere',
        }}
      >
        {kids.familyName ?? t('kids.title')}
      </p>
      <p
        style={{
          margin: '4px 0 0',
          fontSize: 12,
          lineHeight: 1.6,
          color: 'var(--nb-text-secondary)',
        }}
      >
        {t('kids.rulesCount', { count: kids.ruleCount })} ·{' '}
        {t('kids.channelsCount', { count: kids.channelCount })}
      </p>
      <p
        style={{
          margin: '8px 0 0',
          maxWidth: '38rem',
          fontSize: 11.5,
          lineHeight: 1.65,
          color: 'var(--nb-text-secondary)',
        }}
      >
        {t('kids.managedNote')}
      </p>
    </Panel>
  );
}
